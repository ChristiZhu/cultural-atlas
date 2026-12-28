// For a Pages release set this to the HTTPS origin of the review service (no trailing slash).
// Only this public URL belongs in the static site. Loopback previews always stay local.
const deployedOrigin='https://cultural-atlas-voices.alan-zhu015.chatgpt.site';
const local=['localhost','127.0.0.1'].includes(location.hostname);
export const api=(local?location.origin:deployedOrigin)+'/api/perspectives/';
