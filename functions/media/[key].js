function contentTypeForKey(key) {
    var lower = String(key || "").toLowerCase();
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".webp")) return "image/webp";
    if (lower.endsWith(".gif")) return "image/gif";
    return "image/jpeg";
}

export async function onRequestGet(context) {
    var key = String(context.params.key || "");
    if (!/^[A-Za-z0-9_.-]+$/.test(key)) {
        return new Response("Invalid media key", { status: 400 });
    }
    var cached = await caches.default.match(context.request);
    if (cached) return cached;

    var object = await context.env.IMAGES.get(key);
    if (!object) return new Response("Not found", { status: 404 });

    var headers = new Headers();
    headers.set("Content-Type", object.httpMetadata && object.httpMetadata.contentType || contentTypeForKey(key));
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    if (object.httpEtag) headers.set("ETag", object.httpEtag);
    var response = new Response(object.body, { headers: headers });
    context.waitUntil(caches.default.put(context.request, response.clone()));
    return response;
}
