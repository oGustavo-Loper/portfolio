// Compatibilidade: só o index.html antigo (terminal de antes de dez/2026), ainda guardado
// no cache de quem já visitou, carrega este arquivo. Recarrega uma vez: o reload faz o
// navegador conferir com o servidor e pegar o index novo, que não usa mais este script.
if (!document.getElementById("site") && !sessionStorage.getItem("pf-reload")) {
  sessionStorage.setItem("pf-reload", "1");
  location.reload();
}
