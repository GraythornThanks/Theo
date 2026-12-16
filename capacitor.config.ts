import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.graythorn.theo",
  appName: "Theo",
  webDir: "dist-android",
  server: {
    androidScheme: "http",
    cleartext: true,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_notification",
      iconColor: "#2BB7BA",
    },
  },
};

export default config;
