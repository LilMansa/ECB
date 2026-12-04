// --- IMAGE STORAGE (Using LocalStorage for Instant Loading) ---
const imageDB = {
    init: async function() { return true; },
    saveImage: async function(id, base64) {
        localStorage.setItem('enna_img_' + id, base64);
    },
    getImage: async function(id) {
        return localStorage.getItem('enna_img_' + id) || null;
    },
    deleteImage: async function(id) {
        localStorage.removeItem('enna_img_' + id);
    },

    // Never let a slow or stuck step hang the "Processing image..." message forever
    withTimeout: function(promise, ms, message) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error(message)), ms);
            promise.then(
                (v) => { clearTimeout(timer); resolve(v); },
                (e) => { clearTimeout(timer); reject(e); }
            );
        });
    },

    compressImage: async function(file) {
        let fileToProcess = file;
        try {
            return await this.withTimeout(this.processFile(fileToProcess), 20000,
                "The image took too long to process. Try a smaller photo.");
        } catch (error) {
            console.warn("Direct processing failed, attempting HEIC conversion...", error);
            try {
                if (typeof heic2any === 'undefined') {
                    throw new Error("HEIC converter library not loaded.");
                }
                const convertedBlob = await this.withTimeout(
                    heic2any({ blob: file, toType: "image/jpeg", quality: 0.8 }), 40000,
                    "HEIC conversion took too long.");
                fileToProcess = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
                return await this.withTimeout(this.processFile(fileToProcess), 20000,
                    "The image took too long to process. Try a smaller photo.");
            } catch (heicError) {
                console.error("HEIC conversion failed:", heicError);
                throw new Error("Image format unsupported or too large. Please upload a standard JPG or PNG.");
            }
        }
    },

    // Load a file as something drawable. Uses createImageBitmap when available
    // (low memory, respects phone-camera rotation), otherwise a normal <img>.
    loadDrawable: async function(file) {
        if (typeof createImageBitmap === 'function') {
            try {
                const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
                return { source: bmp, width: bmp.width, height: bmp.height, cleanup: () => { try { bmp.close(); } catch (e) {} } };
            } catch (e1) {
                try {
                    const bmp = await createImageBitmap(file);
                    return { source: bmp, width: bmp.width, height: bmp.height, cleanup: () => { try { bmp.close(); } catch (e) {} } };
                } catch (e2) { /* fall through to <img> */ }
            }
        }
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => resolve({
                source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height,
                cleanup: () => URL.revokeObjectURL(url)
            });
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Image load failed")); };
            img.src = url;
        });
    },

    processFile: async function(file) {
        const MAX = 600; // longest side in pixels
        const d = await this.loadDrawable(file);
        try {
            if (!d.width || !d.height) throw new Error("Image has no size");
            const scale = Math.min(1, MAX / Math.max(d.width, d.height));
            const width = Math.max(1, Math.round(d.width * scale));
            const height = Math.max(1, Math.round(d.height * scale));

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';           // PNG transparency would turn black in a JPEG
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(d.source, 0, 0, width, height);

            // Compress to fit easily in localStorage
            return canvas.toDataURL('image/jpeg', 0.6);
        } finally {
            d.cleanup();
        }
    }
};
