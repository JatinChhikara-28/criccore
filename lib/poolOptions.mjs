export function poolOptions(connection,vercel,test=false) {
  if (!connection || !URL.canParse(connection)) throw new Error("Configure POSTGRES_URL.");
  const url=new URL(connection);
  if (!["postgresql:", "postgres:"].includes(url.protocol)) throw new Error("PostgreSQL URL required");
  if(test && !vercel) {
    if(url.host!=="127.0.0.1:55432" || url.pathname!=="/criccore_test" || url.search || url.username!=="criccore_app")
      throw new Error("Browser tests require isolated criccore_test.");
    return {schema:"public",pool:{connectionString:url.href,max:5,pipeline:true}};
  }
  if (!url.hostname.endsWith(".pooler.supabase.com") || !["5432","6543"].includes(url.port) ||
      url.pathname!=="/postgres" || !url.password || !/^criccore_app\.[a-z0-9]+$/.test(url.username) ||
      url.searchParams.get("sslmode")!=="verify-full" ||
      url.searchParams.get("sslrootcert")!=="prisma/supabase-ca.crt" || url.searchParams.size!==2)
    throw new Error("Set POSTGRES_URL to the restricted Supabase runtime URL with the bundled CA.");
  if (vercel) {
    // Supavisor transaction mode. PrismaPg uses unnamed statements by default.
    url.port="6543";
  }
  return {schema:"criccore",pool:{
    connectionString:url.href, max:vercel?2:5, connectionTimeoutMillis:10000,
    ...(vercel?{idleTimeoutMillis:5000,allowExitOnIdle:true}:{}),
  }};
}
