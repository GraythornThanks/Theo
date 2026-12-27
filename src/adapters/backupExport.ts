import { Capacitor, registerPlugin } from "@capacitor/core";

const BackupExport = registerPlugin<{
  save(options: { filename: string; content: string }): Promise<{ saved: boolean }>;
}>("BackupExport");

export async function exportDocument(filename: string, content: string) {
  if (Capacitor.isNativePlatform()) {
    if (!Capacitor.isPluginAvailable("BackupExport")) {
      throw new Error("此客户端不支持保存文件，请更新客户端或使用网页版导出");
    }
    const { saved } = await BackupExport.save({ filename, content });
    return saved ? "saved" : "cancelled";
  }

  const type = filename.endsWith(".json") ? "application/json" : "text/markdown";
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
    return "requested";
  } finally {
    link.remove();
    // Give the browser time to consume the URL after the click.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
