import { json, bad, requireRole } from "./_utils.js";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_BUCKET_BYTES = 8 * 1024 * 1024 * 1024;

async function getBucketBytes(bucket) {
    var total = 0;
    var cursor;
    do {
        var page = await bucket.list({ limit: 1000, cursor: cursor });
        for (var i = 0; i < page.objects.length; i++) total += Number(page.objects[i].size) || 0;
        cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    return total;
}

function extensionForType(type) {
    if (type === "image/png") return "png";
    if (type === "image/webp") return "webp";
    if (type === "image/gif") return "gif";
    return "jpg";
}

export async function onRequestPost(context) {
    var gate = await requireRole(context.request, context.env, "admin");
    if (gate.error) return gate.error;
    if (!context.env.IMAGES) return bad(503, "image storage is not configured");

    var form;
    try {
        form = await context.request.formData();
    } catch (e) {
        return bad(400, "invalid image upload");
    }
    var file = form.get("file");
    if (!file || typeof file.arrayBuffer !== "function") return bad(400, "missing image file");
    if (!String(file.type || "").startsWith("image/")) return bad(415, "only image files are supported");
    if (file.size > MAX_UPLOAD_BYTES) return bad(413, "image is too large");
    var currentBytes = await getBucketBytes(context.env.IMAGES);
    if (currentBytes + file.size > MAX_BUCKET_BYTES) {
        return bad(413, "image storage budget reached");
    }

    var name = String(form.get("name") || "product").replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 80) || "product";
    var key = "product-" + Date.now() + "-" + crypto.randomUUID().slice(0, 8) + "." + extensionForType(String(file.type || "").toLowerCase());
    await context.env.IMAGES.put(key, file, {
        httpMetadata: {
            contentType: String(file.type || "").toLowerCase(),
            contentDisposition: "inline"
        },
        customMetadata: { sourceName: name }
    });

    var url = new URL("/media/" + key, context.request.url).toString();
    return json({ url: url, key: key, bytes: file.size });
}
