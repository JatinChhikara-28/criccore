import { Geist_Mono, Instrument_Sans, Instrument_Serif } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { headers } from "next/headers";
import "./globals.css";
import AdminVerification from "@/Components/AdminVerification";

const sans = Instrument_Sans({variable:"--instrument", subsets:["latin"]});
const serif = Instrument_Serif({variable:"--accent", weight:"400", style:"italic", subsets:["latin"]});
const mono = Geist_Mono({variable:"--geist", subsets:["latin"]});

export const metadata = {
  title: "CricCore",
  description: "Cricket scoring, match history and player statistics.",
};

export default async function RootLayout({ children }) {
  const nonce=(await headers()).get("x-nonce");
  return (
    <html lang="en" suppressHydrationWarning
      className={`${sans.variable} ${serif.variable} ${mono.variable} antialiased`}>
      <body>
        <ThemeProvider nonce={nonce} attribute="class" defaultTheme="light" enableSystem={false}
          storageKey="criccore-theme">
          {["local","cloud"].includes(process.env.CRICCORE_MODE) &&
            <div className="databaseBanner" data-mode={process.env.CRICCORE_MODE}>
              {process.env.CRICCORE_MODE==="cloud"?"Supabase · LIVE DATA · Changes affect all scorers":"Local PostgreSQL · Development"}
            </div>}
          <AdminVerification>{children}</AdminVerification>
        </ThemeProvider>
      </body>
    </html>
  );
}
