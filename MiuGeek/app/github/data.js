const paths = /^\/(?:issues\/[1-9][0-9]*|pull\/[1-9][0-9]*|releases\/latest)$/
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0
function cleanGithubCache(value,key,now=Date.now()) {
  if (!value || value.key !== key || !Number.isSafeInteger(value.time) || 
      value.time < 0 || value.time > now + 30000 || !Array.isArray(value.rows)) return null
  const rows=value.rows.slice(0,2).map(row =>
    row && typeof row.path==='string' && row.path.length<=40 && paths.test(row.path) &&
    typeof row.title==='string' && typeof row.kind==='string' ?
      {path:row.path,kind:row.kind.slice(0,24),title:row.title.slice(0,180)} : null)
  if (rows.some(row=>row===null)) return null
  return {key,time:value.time,rows,stars:count(value.stars)}
}
export {cleanGithubCache}
