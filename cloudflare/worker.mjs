var worker_default = { async fetch(request, env) {
  const u = new URL(request.url);
  if (u.protocol !== "https:") {
    u.protocol = "https:";
    return Response.redirect(u.toString(), 308);
  }
  return env.ASSETS.fetch(request);
} };
export { worker_default as default };
