export function poolOptions(connection,vercel) {
  if (!connection || !URL.canParse(connection)) throw new Error("Configure POSTGRES_URL.");
  const url=new URL(connection);
  if (!["postgresql:", "postgres:"].includes(url.protocol)) throw new Error("PostgreSQL URL required");
  const remote=!["127.0.0.1","localhost","[::1]"].includes(url.hostname);
  if(remote && (!/^criccore_app(?:\.[a-z0-9]+)?$/.test(url.username) || url.searchParams.get("sslmode")!=="verify-full"))
    throw new Error("Use the restricted CricCore database login with sslmode=verify-full.");
  if (vercel) {
    if (!url.hostname.endsWith(".pooler.supabase.com") || !["5432","6543"].includes(url.port) ||
        url.pathname!=="/postgres" || !url.password || !url.username.startsWith("criccore_app.") ||
        url.searchParams.get("sslrootcert")!=="prisma/supabase-ca.crt" || url.searchParams.size!==2)
      throw new Error("Use the CricCore Supabase runtime URL with the bundled CA on Vercel.");
    // Supavisor transaction mode. PrismaPg uses unnamed statements by default.
    url.port="6543";
  }
  return {schema:remote?"criccore":"public",pool:{
    connectionString:url.href, max:vercel?2:5, connectionTimeoutMillis:10000,
    ...(vercel?{idleTimeoutMillis:5000,allowExitOnIdle:true}:{pipeline:true}),
  }};
}
