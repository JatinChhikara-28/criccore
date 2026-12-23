# Authentication and access

[Architecture index](README.md) · [Provider setup](../ACCOUNTS.md)

A scorer account owns a private library. A player is a cricket record within that library. Adding a player to a team does not give that person a login.

## Password and email flow

1. [Library actions](../../app/api/library/route.js) handle registration and sign-in. [Session helpers](../../lib/session.js) derive a salted password hash with scrypt. Sign-in derives a value from the submitted password and compares it with the stored value.
2. For actions requiring email verification, [challenge code](../../lib/codes.js) creates a six-digit code and stores a keyed digest. The code expires after ten minutes, allows up to five attempts and is single-use. [The email template](../../lib/codeEmail.mjs) supplies the message sent through Resend.
3. A successful login creates a session. The browser receives a random token in a seven-day HttpOnly, SameSite=Lax cookie. The app sets Secure outside local development. The database stores a SHA-256 digest of the token.
4. Server requests look up the session and check expiry. Private queries use the account ID to scope records. [Account actions](../../app/api/account/route.js) manage credentials and sessions. `AuthLimit` stores counters for rate-limited actions.

## Google sign-in

[Google authentication](../../app/api/google/route.js) begins with a POST. The handler uses state, a nonce and PKCE to connect the authorization request with its callback. A short-lived signed cookie carries the temporary state. The callback checks the returned identity before creating a session or linking an account.

For local development, the JavaScript origin is `http://localhost:3000` and the callback is `http://localhost:3000/api/google`. The library page is the destination inside CricCore. If verification fails, compare the browser origin, `APP_URL` and registered callback, including scheme, host and port.

## Avatars and spectator access

[Avatar processing](../../lib/avatars.mjs) validates JPEG, PNG or WebP uploads, limits input to 2 MB and 20 megapixels and creates a 160-pixel square image. With Cloudinary configured, the server retrieves protected images through the [avatar route](../../app/api/avatar/route.js) after checking ownership. Local storage can use database bytes.

[Sharing](../../app/api/share/route.js) gives a spectator read access to one match. The viewer reads the token from the URL fragment and sends it as a bearer credential to the live endpoint. The database keeps its digest. Revoke or replace the link if it reaches the wrong audience. Keep complete spectator URLs, session cookies, verification codes and provider secrets out of logs and screenshots.
