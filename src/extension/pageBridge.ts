type WindowWithYouTube = Window & {
  ytInitialPlayerResponse?: unknown;
};

const response = (window as WindowWithYouTube).ytInitialPlayerResponse;

window.postMessage(
  {
    source: "kasli-page-bridge",
    type: "KASLI_PLAYER_RESPONSE",
    payload: response ?? null
  },
  window.location.origin
);
