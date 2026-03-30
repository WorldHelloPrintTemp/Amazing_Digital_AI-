export function extractDominantColors(file: File): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 50;
      canvas.height = 50;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(["#4f46e5", "#7c3aed", "#2563eb"]);
        URL.revokeObjectURL(url);
        return;
      }
      ctx.drawImage(img, 0, 0, 50, 50);
      const imageData = ctx.getImageData(0, 0, 50, 50);
      const data = imageData.data;
      const colorMap: Map<string, number> = new Map();

      for (let i = 0; i < data.length; i += 4) {
        const r = Math.round(data[i] / 32) * 32;
        const g = Math.round(data[i + 1] / 32) * 32;
        const b = Math.round(data[i + 2] / 32) * 32;
        const key = `${r},${g},${b}`;
        colorMap.set(key, (colorMap.get(key) || 0) + 1);
      }

      const sorted = [...colorMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .filter(([key]) => {
          const [r, g, b] = key.split(",").map(Number);
          const brightness = (r + g + b) / 3;
          return brightness > 20 && brightness < 235;
        })
        .map(([key]) => {
          const [r, g, b] = key.split(",").map(Number);
          return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
        });

      URL.revokeObjectURL(url);
      resolve(sorted.length > 0 ? sorted : ["#4f46e5", "#7c3aed", "#2563eb"]);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(["#4f46e5", "#7c3aed", "#2563eb"]);
    };
    img.src = url;
  });
}
