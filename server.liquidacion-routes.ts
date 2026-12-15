// FLOTAIA - LIQUIDACION SEMANAL 1.0
// Registrar desde server.ts junto a las rutas operativas.

type RouteDeps = {
  db:any; sql:any; requireAuth:any;
  getCurrentUser:(req:any)=>Promise<any>;
  logAudit:(...args:any[])=>Promise<any>;
  rowsOf:(result:any)=>any[];
  firstOf:(result:any)=>any;
  nullable:(value:any)=>any;
};

export function registerWeeklyLiquidationRoutes(app:any,d:RouteDeps){
  const {db,sql,requireAuth,getCurrentUser,logAudit,rowsOf,firstOf,nullable}=d;
  const management=["Propietario","Gerente","Supervisor","Asistente","Founder","Administrador SETII"];
  const roleFor=(current:any)=>{
    const role=String(current?.rol??current?.rol_nombre??"").trim().toLowerCase();
    if(["driver","conductor"].includes(role))return "Conductor";
    if(["founder","owner","propietario","administrador","admin"].includes(role))return "Propietario";
    if(["manager","gerente"].includes(role))return "Gerente";
    if(role==="supervisor")return "Supervisor";
    if(["assistant","asistente"].includes(role))return "Asistente";
    return current?.rol??current?.rol_nombre??"Usuario";
  };

  const auth=async(req:any,res:any)=>{
    const current=await getCurrentUser(req);
    if(!current){res.status(403).json({error:"Access denied"});return null;}
    return current;
  };

  app.get("/api/liquidaciones-semanales",requireAuth,async(req:any,res:any)=>{
    try{
      const current=await auth(req,res); if(!current)return;
      const inicio=String(req.query.semanaInicio||"");
      const r=await db.execute(sql`
        select l.*, concat_ws(' ',c.nombres,c.apellidos) as conductor_nombre
        from public.flotaia_liquidaciones_semanales l
        left join public.conductores c on c.id=l.conductor_id
        left join public.flotaia_liquidacion_periodos_historicos h
          on h.empresa_id=l.empresa_id and h.liquidacion_id=l.id
        where l.empresa_id=${current.empresa_id}::uuid
        ${inicio?sql`and coalesce(h.periodo_operativo_inicio,l.semana_inicio)=date_trunc('week', ${inicio}::date)::date`:sql``}
        ${roleFor(current)==="Conductor"?sql`
          and l.conductor_id=(select id from public.conductores
            where usuario_id=${current.id}::uuid limit 1)`:sql``}
        order by l.semana_inicio desc, conductor_nombre
      `);
      res.json(rowsOf(r));
    }catch(e:any){res.status(500).json({error:e.message});}
  });

  app.get("/api/liquidaciones-semanales/rendiciones",requireAuth,async(req:any,res:any)=>{
    try{
      const current=await auth(req,res); if(!current)return;
      const requested=String(req.query.semanaInicio||"");
      const r=await db.execute(sql`
        with periodo as (
          select date_trunc('week',
            coalesce(nullif(${requested},'')::date,current_date)
          )::date as inicio
        )
        select
          r.id,r.turno_id,r.conductor_id,
          concat_ws(' ',c.nombres,c.apellidos) as conductor_nombre,
          t.fecha as fecha_operativa,
          r.estado,r.apertura_bs,r.ingresos_bs,r.egresos_bs,
          r.dinero_entregado_bs,r.saldo_esperado_bs,r.diferencia_bs,
          r.qr_deposito_bs,r.efectivo_entregado_bs
        from public.flotaia_rendiciones r
        inner join public.flotaia_turnos t
          on t.id=r.turno_id and t.empresa_id=r.empresa_id
        left join public.conductores c on c.id=r.conductor_id
        cross join periodo p
        where r.empresa_id=${current.empresa_id}::uuid
          and t.fecha between p.inicio and (p.inicio+6)
          ${roleFor(current)==="Conductor"?sql`
            and r.conductor_id=(
              select id from public.conductores
              where usuario_id=${current.id}::uuid limit 1
            )`:sql``}
        order by t.fecha,conductor_nombre
      `);
      res.json(rowsOf(r));
    }catch(e:any){
      console.error("[LIQUIDACION RENDICIONES ERROR]",e);
      res.status(500).json({error:e.message});
    }
  });
  app.post("/api/liquidaciones-semanales/generar",requireAuth,async(req:any,res:any)=>{
    try{
      const current=await auth(req,res); if(!current)return;
      if(!management.includes(roleFor(current)))
        return res.status(403).json({error:"No autorizado"});

      const requested=req.body?.semanaInicio?String(req.body.semanaInicio):"";

      if(requested){
        const parsed=new Date(`${requested}T00:00:00Z`);
        if(!/^\d{4}-\d{2}-\d{2}$/.test(requested)||
           !Number.isFinite(parsed.getTime())||
           parsed.toISOString().slice(0,10)!==requested)
          return res.status(400).json({error:"La fecha de inicio no es valida."});
      }

      const result=await db.transaction(async(tx:any)=>{
        const companyLock=firstOf(await tx.execute(sql`
          select id
          from public.empresas
          where id=${current.empresa_id}::uuid
          for update
        `));

        if(!companyLock)
          throw new Error("Empresa activa no encontrada.");

        const period=firstOf(await tx.execute(sql`
          select case
            when nullif(${requested},'') is not null
              then date_trunc('week',${requested}::date)::date
            else ((current_date-((extract(isodow from current_date)::int-1)*interval '1 day'))::date-7)
          end as inicio
        `));

        const inicio=period.inicio;
        const fin=new Date(`${inicio}T00:00:00Z`);
        fin.setUTCDate(fin.getUTCDate()+6);
        const finISO=fin.toISOString().slice(0,10);

        const tarifa=firstOf(await tx.execute(sql`
          select modalidad,tarifa_bs
          from public.flotaia_empresa_tarifas_liquidacion
          where empresa_id=${current.empresa_id}::uuid
            and activo=true
            and vigente_desde<=${inicio}::date
            and (vigente_hasta is null or vigente_hasta>=${finISO}::date)
          order by vigente_desde desc,created_at desc
          limit 1
          for share
        `));

        if(!tarifa)
          throw Object.assign(
            new Error("La empresa no tiene una tarifa activa que cubra toda la semana seleccionada."),
            {status:409}
          );

        if(tarifa.modalidad!=="PAGO_POR_VUELTA")
          throw Object.assign(
            new Error("La modalidad comercial de esta empresa todavia no esta habilitada para generacion automatica."),
            {status:409}
          );

        const tarifaBs=Number(tarifa.tarifa_bs);
        if(!Number.isFinite(tarifaBs)||tarifaBs<0)
          throw Object.assign(
            new Error("La tarifa configurada no es valida."),
            {status:409}
          );

        const drivers=rowsOf(await tx.execute(sql`
          select id
          from public.conductores
          where empresa_id=${current.empresa_id}::uuid
            and estado='Activo'
          order by nombres,apellidos
        `));

        const turnosAgrupados=rowsOf(await tx.execute(sql`
          select conductor_id,
                 coalesce(sum(vueltas_realizadas),0)::int as carreras
          from public.flotaia_turnos
          where empresa_id=${current.empresa_id}::uuid
            and fecha between ${inicio}::date and ${finISO}::date
            and estado='CERRADO'
          group by conductor_id
        `));

        const carrerasPorConductor=new Map<string,number>();

        for(const row of turnosAgrupados){
          carrerasPorConductor.set(
            String(row.conductor_id),
            Number(row.carreras||0)
          );
        }

        let created=0;
        let updated=0;
        let protectedCount=0;

        for(const c of drivers){
          const carreras=carrerasPorConductor.get(String(c.id))||0;
          const bruto=Number((carreras*tarifaBs).toFixed(2));

          const exists=firstOf(await tx.execute(sql`
            select l.id,l.estado
            from public.flotaia_liquidaciones_semanales l
            left join public.flotaia_liquidacion_periodos_historicos h
              on h.empresa_id=l.empresa_id
              and h.liquidacion_id=l.id
            where l.empresa_id=${current.empresa_id}::uuid
              and l.conductor_id=${c.id}::uuid
              and (
                (l.semana_inicio=${inicio}::date
                 and l.semana_fin=${finISO}::date)
                or
                (h.periodo_operativo_inicio=${inicio}::date
                 and h.periodo_operativo_fin=${finISO}::date)
              )
            order by (h.id is not null) desc
            limit 1
            for update of l
          `));

          if(exists?.id){
            if(["APROBADA","PAGADA","CERRADA"].includes(exists.estado)){
              protectedCount++;
              continue;
            }

            const updateResult=await tx.execute(sql`
              update public.flotaia_liquidaciones_semanales
              set carreras=${carreras},
                  tarifa_carrera_bs=${tarifaBs},
                  bruto_bs=${bruto},
                  updated_at=now()
              where id=${exists.id}::uuid
              returning id
            `);

            if(!firstOf(updateResult))
              throw new Error("La liquidacion existente no fue actualizada.");

            updated++;
          }else{
            await tx.execute(sql`
              insert into public.flotaia_liquidaciones_semanales
                (empresa_id,conductor_id,semana_inicio,semana_fin,carreras,
                 tarifa_carrera_bs,bruto_bs,generada_por)
              values
                (${current.empresa_id}::uuid,${c.id}::uuid,
                 ${inicio}::date,${finISO}::date,${carreras},
                 ${tarifaBs},${bruto},${current.id}::uuid)
            `);

            created++;
          }
        }

        return {inicio,finISO,created,updated,protectedCount};
      });

      await logAudit(
        current.correo||"System",
        "Generacion de liquidacion semanal",
        "Liquidacion semanal",
        req,
        {
          semanaInicio:result.inicio,
          semanaFin:result.finISO,
          creadas:result.created,
          actualizadas:result.updated,
          protegidas:result.protectedCount
        }
      );

      res.status(201).json({
        semanaInicio:result.inicio,
        semanaFin:result.finISO,
        creadas:result.created,
        actualizadas:result.updated,
        protegidas:result.protectedCount
      });
    }catch(e:any){
      console.error("[LIQUIDACION GENERAR ERROR]",e);
      res.status(e?.status||500).json({
        error:e?.message||String(e),
        code:e?.code,
        detail:e?.detail,
        hint:e?.hint,
        constraint:e?.constraint
      });
    }
  });
  app.put("/api/liquidaciones-semanales/:id/aprobar",requireAuth,async(req:any,res:any)=>{
    try{
      const current=await auth(req,res); if(!current)return;
      if(!["Propietario","Gerente","Founder","Administrador SETII"].includes(roleFor(current)))
        return res.status(403).json({error:"Solo Gerencia/Propietario puede aprobar"});
      const row=firstOf(await db.execute(sql`
        update public.flotaia_liquidaciones_semanales
        set estado='APROBADA',aprobada_por=${current.id}::uuid,
            aprobada_at=now(),updated_at=now()
        where id=${req.params.id}::uuid
          and empresa_id=${current.empresa_id}::uuid
          and estado in ('GENERADA','REVISADA','OBSERVADA')
        returning *
      `));
      if(!row)return res.status(409).json({error:"No disponible para aprobacion"});
      await logAudit(current.correo||"System","Aprobacion de liquidacion semanal",
        "Liquidacion semanal",req,{liquidacionId:row.id,total:row.total_pagar_bs});
      res.json(row);
    }catch(e:any){res.status(500).json({error:e.message});}
  });

  app.put("/api/liquidaciones-semanales/:id/pagar",requireAuth,async(req:any,res:any)=>{
    try{
      const current=await auth(req,res); if(!current)return;
      if(!["Propietario","Gerente"].includes(roleFor(current)))
        return res.status(403).json({error:"Solo Gerente/Propietario puede registrar el pago"});
      const b=req.body||{};
      const row=firstOf(await db.execute(sql`
        update public.flotaia_liquidaciones_semanales
        set estado='PAGADA',pagada_por=${current.id}::uuid,pagada_at=now(),
            fecha_pago=coalesce(${nullable(b.fechaPago)}::date,current_date),
            metodo_pago=${nullable(b.metodoPago)},
            referencia_pago=${nullable(b.referenciaPago)},updated_at=now()
        where id=${req.params.id}::uuid
          and empresa_id=${current.empresa_id}::uuid and estado='APROBADA'
        returning *
      `));
      if(!row)return res.status(409).json({error:"Debe estar APROBADA antes de pagar"});
      await logAudit(current.correo||"System","Pago de liquidacion semanal",
        "Liquidacion semanal",req,{liquidacionId:row.id,total:row.total_pagar_bs,
        metodoPago:b.metodoPago,referenciaPago:b.referenciaPago});
      res.json(row);
    }catch(e:any){res.status(500).json({error:e.message});}
  });
}
