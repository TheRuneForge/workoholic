(function () {
  var root = document.getElementById("wizard");

  function text(tag, value, className) {
    var node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function button(label, onClick, secondary) {
    var node = text("button", label, secondary ? "secondary" : "");
    node.type = "button";
    node.onclick = function () {
      node.disabled = true;
      onClick().then(
        function () {
          node.disabled = false;
        },
        function (error) {
          node.disabled = false;
          alert(error instanceof Error ? error.message : "Något gick fel. Försök igen.");
        },
      );
    };
    return node;
  }

  function call(path, method) {
    return fetch(path, { method: method, credentials: "same-origin" }).then(function (response) {
      return response.json().then(function (body) {
        if (!response.ok) throw new Error(body && body.error ? body.error : "Något gick fel. Försök igen.");
        return body;
      });
    });
  }

  function render(state) {
    root.replaceChildren();
    if (state.state === "closed") {
      root.append(
        text("h2", "Installationen är stängd"),
        text(
          "p",
          "Guiden kräver att Cloudflare Access skyddar appen. Access skapas av driftsättningen när Build-token har behörigheten Access: Apps and Policies: Edit. Driftsätt igen när behörigheten är på plats.",
        ),
      );
      return;
    }
    if (state.state === "unclaimed") {
      root.append(
        text("h2", "Steg 1 av 2: bli admin"),
        text("p", "Du är inloggad via Cloudflare Access som " + state.email + "."),
        text("p", "Den som tar admin-kontot här är den enda som kan köra guiden igen."),
        button("Bli admin", function () {
          return call("/api/setup/claim", "POST").then(render);
        }),
      );
      return;
    }
    if (state.state === "other") {
      root.append(
        text("h2", "Installationen är klar"),
        text("p", "Appen har redan en admin. Du är inloggad som " + state.email + "."),
        (function () {
          var link = text("a", "Till dashboarden");
          link.href = "/";
          return link;
        })(),
      );
      return;
    }
    var next = document.createElement("a");
    next.href = "/#system";
    next.textContent = "Steg 2 av 2: öppna System och fyll i inställningarna";
    root.append(
      text("h2", "Du är admin"),
      text("p", "Admin: " + state.email + " (sedan " + state.claimedAt.slice(0, 10) + ")."),
      next,
      text("p", "Vill du köra guiden igen släpper du admin-kontot. Nästa besök startar guiden på nytt.", "muted"),
      button(
        "Kör guiden igen",
        function () {
          return call("/api/setup/reset", "POST").then(render);
        },
        true,
      ),
    );
  }

  call("/api/setup", "GET").then(render, function (error) {
    root.replaceChildren(text("p", error instanceof Error ? error.message : "Något gick fel. Försök igen."));
  });
})();
