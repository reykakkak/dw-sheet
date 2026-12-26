// работает всегда, даже когда лист закрыт
import OBR from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";

const NS = "com.example.dwsheet2";
const ID = NS + "/overlay";
let timer;

OBR.onReady(() => OBR.broadcast.onMessage(NS + "/dice", async (e) => {
  const d = e.data.map((x) => x.join(".")).join(",");
  clearTimeout(timer);
  await OBR.modal.close(ID);
  await OBR.modal.open({ id: ID, url: `/dw-sheet/overlay.html?d=${d}`,
    fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true });
  timer = setTimeout(() => OBR.modal.close(ID), 4500);
}));
