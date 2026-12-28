import type { MetadataRoute } from "next";

// Makes "Thêm vào màn hình chính" on the boss's iPhone open the phone screen
// full-size. Only the phone version is meant to be installed, hence /field.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ý Ân: Giao việc",
    short_name: "Ý Ân",
    start_url: "/field",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [{ src: "/apple-icon", sizes: "180x180", type: "image/png" }],
  };
}
