(() => {
  let configuration;
  let google;

  function getConfiguration() {
    if (!configuration) {
      configuration = fetch("/api/auth/bot-protection", {
        credentials: "same-origin",
        cache: "no-store",
      }).then((response) => {
        if (!response.ok) throw new Error("Security verification is temporarily unavailable.");
        return response.json();
      }).catch((error) => {
        configuration = undefined;
        throw error;
      });
    }
    return configuration;
  }

  function loadGoogle() {
    if (window.grecaptcha?.render) return Promise.resolve(window.grecaptcha);
    if (!google) {
      google = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        const fail = () => {
          clearTimeout(timer);
          script.remove();
          google = undefined;
          reject(new Error("Security verification could not load. Check your connection and try again."));
        };
        const timer = setTimeout(fail, 15000);
        window.__rqCaptchaLoaded = () => {
          clearTimeout(timer);
          if (!window.grecaptcha?.render) return fail();
          resolve(window.grecaptcha);
        };
        script.src = "https://www.google.com/recaptcha/api.js?onload=__rqCaptchaLoaded&render=explicit";
        const nonce = document.querySelector("script[nonce]")?.nonce;
        if (nonce) script.nonce = nonce;
        script.async = true;
        script.onerror = fail;
        document.head.append(script);
      });
    }
    return google;
  }

  function create(container, action) {
    const invisible = document.createElement("div");
    const checkbox = document.createElement("div");
    checkbox.hidden = true;
    container.replaceChildren(invisible, checkbox);
    let mode = "v3";
    let v3Widget;
    let v2Widget;
    let disposed = false;

    return {
      async proof(website) {
        const config = await getConfiguration();
        if (!config.enabled) return { website };
        const api = await loadGoogle();
        if (disposed) throw new Error("Security verification expired. Try again.");
        container.hidden = false;
        if (mode === "v2") {
          const token = api.getResponse(v2Widget);
          if (!token) throw new Error("Complete the security check first.");
          return { website, version: "v2", token };
        }
        if (v3Widget === undefined) {
          // Explicitly render a v3 client alongside the independent v2 widget.
          v3Widget = api.render(invisible, {
            sitekey: config.v3SiteKey,
            size: "invisible",
            badge: "bottomright",
          });
        }
        let timeout;
        const token = await Promise.race([
          api.execute(v3Widget, { action }),
          new Promise((_, reject) => {
            timeout = setTimeout(() => reject(new Error("Security verification timed out. Please try again.")), 15000);
          }),
        ]).finally(() => clearTimeout(timeout));
        if (!token || disposed) throw new Error("Security verification expired. Try again.");
        return { website, version: "v3", token };
      },
      async requireChallenge() {
        const config = await getConfiguration();
        const api = await loadGoogle();
        if (!config.enabled || disposed) return;
        mode = "v2";
        container.hidden = false;
        checkbox.hidden = false;
        if (v2Widget === undefined) {
          v2Widget = api.render(checkbox, {
            sitekey: config.v2SiteKey,
            size: container.clientWidth < 315 ? "compact" : "normal",
            theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
          });
        } else {
          api.reset(v2Widget);
        }
      },
      reset() {
        if (v2Widget !== undefined && window.grecaptcha) window.grecaptcha.reset(v2Widget);
      },
      dispose() {
        disposed = true;
        if (window.grecaptcha) {
          if (v2Widget !== undefined) window.grecaptcha.reset(v2Widget);
          if (v3Widget !== undefined) window.grecaptcha.reset(v3Widget);
        }
      },
    };
  }

  window.rqBotProtection = { create };
})();
