export function validOrigin(req,hosts=[]) {
  const host=req.headers.host
  const secure=hosts.length>0
  return !!host && (!secure || hosts.includes(host)) &&
    req.headers.origin===(secure?'https://':'http://')+host
}
