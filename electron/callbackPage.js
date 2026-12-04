// Local OAuth callback. No external styles, fonts, images or scripts.
export function callbackPage(nonce) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width">
  <title>Discord sign-in · Silent x Qxck’s Optimizer</title>
  <style>
    * { box-sizing: border-box }

    body {
      margin: 0;
      background: #0d1118;
      color: #edf0f5;
      font: 14px/1.7 'Segoe UI', system-ui, sans-serif;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 30px 20px;
    }

    .wrap { width: min(650px, 100%) }

    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 12px;
      padding-bottom: 24px;
      border-bottom: 1px solid #2c3340;
    }

    .mark {
      width: 34px;
      height: 34px;
      border: 1px solid #727f94;
      display: grid;
      place-items: center;
      font-weight: 700;
      font-size: 11px;
      border-radius: 4px;
    }

    .brand > span:last-child {
      margin-left: auto;
      font-size: 10px;
      color: #77869e;
    }

    main { padding: 42px 0 20px }

    .eyebrow {
      font-size: 10px;
      font-weight: 600;
      letter-spacing: .13em;
      color: #8396b2;
      text-transform: uppercase;
    }

    .symbol {
      margin: 28px 0 20px;
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: #213652;
      color: #c1d7f4;
      font-size: 22px;
    }

    .spinner {
      width: 18px;
      height: 18px;
      border: 2px solid #455b7a;
      border-top-color: #d7e5fc;
      border-radius: 50%;
      animation: spin .8s linear infinite;
    }

    h1 {
      font-weight: 600;
      letter-spacing: -1.2px;
      font-size: 36px;
      line-height: 1.2;
      margin: 0 0 18px;
    }

    p {
      margin: 0;
      color: #a6b3c7;
      font-size: 13px;
      max-width: 530px;
    }

    #details {
      display: flex;
      gap: 20px;
      flex-wrap: wrap;
      border-top: 1px solid #2c3340;
      padding-top: 20px;
      margin-top: 27px;
      font-size: 11px;
      color: #a9b7ca;
    }

    .step { display: flex; gap: 8px }
    .tick { color: #b3c9e7 }

    button {
      margin-top: 27px;
      background: #dfe8f5;
      color: #142036;
      border: 0;
      padding: 12px 23px;
      border-radius: 4px;
      font: 600 12px 'Segoe UI', sans-serif;
      cursor: pointer;
    }

    button:hover { background: white }

    button:focus-visible {
      outline: 2px solid #a5c3f0;
      outline-offset: 4px;
    }

    #hint { margin-top: 10px; font-size: 11px }

    .bottom {
      margin-top: 20px;
      font-size: 11px;
      color: #8191a8;
    }

    .progress {
      display: flex;
      gap: 24px;
      list-style: none;
      padding: 23px 0 0;
      margin: 25px 0 0;
      border-top: 1px solid #2c3340;
      color: #6e7f96;
      font-size: 10px;
    }

    .progress li:first-child { color: #b4c5dc }

    body[data-state=success] .progress { color: #b4c5dc }

    body[data-state=error] .symbol {
      background: #352529;
      color: #e6afb2;
    }

    footer {
      margin-top: 25px;
      font-size: 10px;
      color: #64768e;
      display: flex;
      justify-content: space-between;
    }

    [hidden] { display: none !important }

    @keyframes spin { to { transform: rotate(360deg) } }

    @media (prefers-reduced-motion: reduce) {
      .spinner { animation: none }
    }

    @media (max-width: 480px) {
      h1 { font-size: 29px }
      .brand > span:last-child { display: none }
      .progress { gap: 15px }
    }
body{background:#111419;color:#e6eaf0}.wrap{width:min(620px,100%);border:1px solid #ffffff20;border-radius:12px;background:#191e26;padding:32px 36px}.brand{border-color:#ffffff18;padding-bottom:21px}.mark{background:#b7c7df;color:#192333;border:0;border-radius:6px}main{padding:32px 0 12px}h1{font-size:34px;font-weight:550;letter-spacing:-1.3px}button{border-radius:6px;background:#b7c7df}.progress{gap:16px;border-color:#ffffff18}footer{color:#9aa5b6}@media(max-width:500px){.wrap{padding:25px 22px}.brand>span:last-child{display:none}h1{font-size:28px}}
    body{background:#101418}.wrap{background:#f4f1e9;color:#172126;border:0;border-top:5px solid #75b9a7;border-radius:5px}.wrap main{background:transparent}.wrap h1,.brand strong{color:#172126}.wrap p,.wrap #hint,.wrap footer,.wrap .progress li,.brand>span:last-child{color:#51615e}.wrap .brand,.wrap .progress{border-color:#c8d2cb}.wrap .mark,.wrap button{background:#23493f;color:#fff}.wrap .symbol{border-radius:50%}.wrap .eyebrow{color:#285f50}body[data-state=error] .wrap{border-top-color:#ac5d44}
  </style>
</head>
<body data-state="pending">
  <div class="wrap">
    <header class="brand">
      <span class="mark" aria-hidden="true">S×Q</span>
      <strong>Silent x Qxck’s Optimizer</strong>
      <span>DISCORD SIGN-IN</span>
    </header>

    <main>
      <div class="eyebrow" id="eyebrow">Verifying membership</div>
      <div class="symbol" id="symbol" aria-hidden="true"><span class="spinner"></span></div>

      <div role="status" aria-live="polite">
        <h1 id="heading">Checking your access.</h1>
        <p id="status">Keep the optimizer open while we verify your Discord account. You’ll continue in the desktop app.</p>
      </div>

      <div id="details" hidden>
        <div class="step"><span class="tick">✓</span>Membership verified</div>
        <div class="step"><span class="tick">✓</span>Encrypted login saved</div>
      </div>

      <button id="close" hidden>Close this tab</button>
      <p id="hint" hidden></p>
      <p class="bottom" id="next">This page updates when verification finishes.</p>

      <ol class="progress">
        <li>01 / Authorize</li>
        <li>02 / Verify access</li>
        <li>03 / Return to optimizer</li>
      </ol>

      <noscript>Enable JavaScript and restart sign-in from the app.</noscript>
    </main>

    <footer>
      <span>Your Discord password stays with Discord.</span>
      <span>SILENT × QXCK</span>
    </footer>
  </div>

  <script nonce="${nonce}">
    (async () => {
      const fragment = new URLSearchParams(location.hash.slice(1));
      history.replaceState(null, '', location.pathname);

      const payload = {
        state: fragment.get('state'),
        accessToken: fragment.get('access_token'),
        tokenType: fragment.get('token_type'),
        error: fragment.get('error')
      };

      function finish(success, message) {
        document.body.dataset.state = success ? 'success' : 'error';
        document.getElementById('symbol').textContent = success ? '✓' : '!';
        document.getElementById('heading').textContent = success ? 'You’re signed in.' : 'Couldn’t verify your access.';
        document.getElementById('eyebrow').textContent = success ? 'Verification complete' : 'Sign-in needs attention';
        document.getElementById('status').textContent = message;
        document.getElementById('details').hidden = !success;
        document.getElementById('close').hidden = false;
        document.getElementById('next').textContent = success
          ? 'Switch back to the optimizer to choose your game. No tweaks have been applied.'
          : 'Return to the optimizer to retry. If a retry countdown is shown, wait for it to finish.';
      }

      document.getElementById('close').addEventListener('click', () => {
        window.close();
        setTimeout(() => {
          const hint = document.getElementById('hint');
          hint.hidden = false;
          hint.textContent = 'If your browser keeps this tab open, close it using its × button.';
        }, 200);
      });

      if (!payload.state) {
        finish(false, 'No Discord callback was received. Start sign-in from the optimizer.');
        return;
      }

      try {
        const response = await fetch('/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await response.json();
        finish(
          response.ok && result.success,
          result.success
            ? 'Your membership is confirmed and your login has been saved. You can close this tab.'
            : result.error || 'Sign-in failed. Return to the optimizer to retry.'
        );
      } catch {
        finish(false, 'The optimizer could not receive the login. Keep it open and retry.');
      }
    })();
  </script>
</body>
</html>`;
}
