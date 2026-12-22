export type SecurityView = { kind:"digital-hanif" } | { kind:"customer"; tenantId:string };
export interface SecurityAlert {
  tenantId:string;
  incidentId:string;
  applicationId:string;
  severity:"low"|"medium"|"high"|"critical";
  status:"open"|"investigating"|"contained"|"resolved";
  occurredAt:string;
  reasonCode:string;
}
export interface OperationsStore {
  // Resolve administrator from verified server session, enforce role and
  // active support grant, and return only authorized tenant IDs for this view.
  authorize(view:SecurityView):Promise<readonly string[]|null>;
  // Query with tenant predicates bound to scope. Return minimized metadata only.
  alerts(tenantIds:readonly string[],limit:number):Promise<readonly SecurityAlert[]>;
}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const severities=new Set(["low","medium","high","critical"]);
const statuses=new Set(["open","investigating","contained","resolved"]);

export async function securityOperationsSnapshot(view:SecurityView,store:OperationsStore):Promise<{
  view:SecurityView; alerts:SecurityAlert[]; counts:Record<string,number>;
}|null>{
  if(view.kind!=="digital-hanif"&&view.kind!=="customer"||
     view.kind==="customer"&&!uuid.test(view.tenantId))return null;
  try{
    const tenants=await store.authorize(view);
    if(!tenants||!tenants.length||tenants.length>1000||!tenants.every(v=>uuid.test(v)))return null;
    const allowed=new Set(tenants);
    if(view.kind==="customer"&&(allowed.size!==1||!allowed.has(view.tenantId)))return null;
    const rows=await store.alerts([...allowed],200);
    if(rows.length>200)return null;
    const alerts:SecurityAlert[]=[];
    const counts:Record<string,number>={low:0,medium:0,high:0,critical:0};
    for(const row of rows){
      if(!allowed.has(row.tenantId)||!uuid.test(row.incidentId)||!uuid.test(row.applicationId)||
        !severities.has(row.severity)||!statuses.has(row.status)||
        !Number.isFinite(Date.parse(row.occurredAt))||
        !/^[a-zA-Z0-9_.-]{1,128}$/.test(row.reasonCode))return null;
      alerts.push({tenantId:row.tenantId,incidentId:row.incidentId,applicationId:row.applicationId,
        severity:row.severity,status:row.status,occurredAt:row.occurredAt,reasonCode:row.reasonCode});
      counts[row.severity]++;
    }
    const current=await store.authorize(view);
    if(!current||current.length!==allowed.size||!current.every(id=>allowed.has(id))||
      new Set(current).size!==allowed.size)return null;
    return {view,alerts,counts};
  }catch{return null;}
}
// Counts cover only the bounded returned alert snapshot. Global aggregates
// need separately authorized queries. Realtime delivery revalidates scope
// after every invalidation; no raw customer evidence in this summary.
