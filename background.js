// работает всегда, даже когда лист закрыт
import OBR from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";

const NS = "com.example.dwsheet2";
let n = 0;

OBR.onReady(() => OBR.broadcast.onMessage(NS + "/dice", async (e) => {
  const d = e.data.map((x) => x.join(".")).join(",");
  const id = `${NS}/overlay${++n}`; // отдельное окно на каждый бросок
  try {
    await OBR.modal.open({ id, url: `/dw-sheet/overlay.html?d=${d}`,
      fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true });
    OBR.broadcast.sendMessage(NS + "/shown", true, { destination: "LOCAL" });
    setTimeout(() => OBR.modal.close(id), 4500);
  } catch (err) {
    OBR.notification.show("Кубики: окно не открылось. " + (err?.message || err?.error?.message || ""));
  }
}));
