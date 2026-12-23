import {NextResponse} from "next/server";
import {randomBytes} from "node:crypto";

export function proxy(request) {
  const development=process.env.NODE_ENV==="development";
  const nonce=randomBytes(18).toString("base64");
  const policy=[
    "default-src 'self'",
    "script-src 'self' 'nonce-"+nonce+"' 'strict-dynamic'"+(development?" 'unsafe-eval'":""),
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'"+(development?" ws: wss:":""),
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
  const headers=new Headers(request.headers);
  headers.set("x-nonce",nonce);
  headers.set("Content-Security-Policy",policy);
  const response=NextResponse.next({request:{headers}});
  response.headers.set("Content-Security-Policy",policy);
  return response;
}

export const config={matcher:["/((?!api/|_next/static|_next/image|favicon.ico|icon.svg|google-g.svg).*)"]};
