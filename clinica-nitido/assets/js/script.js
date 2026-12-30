// TODO: cliente confirmar número real (DDI+DDD+número, só dígitos)
const WHATSAPP_NUMBER = "5511999999999";

function buildWhatsappUrl(message) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

function initWhatsappCtas() {
  document.querySelectorAll("[data-whatsapp-cta]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const message = el.getAttribute("data-whatsapp-msg") || "Olá! Vim pelo site da Nítido Odontologia.";
      window.open(buildWhatsappUrl(message), "_blank", "noopener");
    });
  });
}

function initWhatsappForm() {
  const form = document.getElementById("whatsapp-form");
  if (!form) return;

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const required = ["nome", "telefone", "tratamento"];
    let valid = true;
    const values = {};

    ["nome", "telefone", "tratamento", "mensagem"].forEach((name) => {
      values[name] = form.elements[name].value.trim();
    });

    required.forEach((name) => {
      const field = form.elements[name];
      const group = field.closest(".form__group");
      const filled = field.value.trim().length > 0;
      group.classList.toggle("has-error", !filled);
      if (!filled) valid = false;
    });

    if (!valid) {
      form.querySelector(".has-error input, .has-error select")?.focus();
      return;
    }

    let message = `Olá! Meu nome é ${values.nome}, telefone ${values.telefone}. Tenho interesse em: ${values.tratamento}.`;
    if (values.mensagem) message += ` Mensagem: ${values.mensagem}`;
    window.open(buildWhatsappUrl(message), "_blank", "noopener");
  });
}

function initNavToggle() {
  const toggle = document.querySelector("[data-nav-toggle]");
  const menu = document.querySelector("[data-nav-menu]");
  if (!toggle || !menu) return;

  toggle.addEventListener("click", () => {
    const isOpen = menu.getAttribute("data-open") === "true";
    menu.setAttribute("data-open", String(!isOpen));
    toggle.setAttribute("aria-expanded", String(!isOpen));
  });

  menu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      menu.setAttribute("data-open", "false");
      toggle.setAttribute("aria-expanded", "false");
    });
  });
}

function initScrollReveal() {
  const targets = document.querySelectorAll("[data-reveal]");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduceMotion || !("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 }
  );

  targets.forEach((el) => observer.observe(el));
}

function initParallax() {
  const blob = document.querySelector("[data-parallax]");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.matchMedia("(max-width: 768px)").matches;
  if (!blob || reduceMotion || isMobile) return;

  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const offset = window.scrollY * 0.15;
      blob.style.transform = `translateY(${offset}px)`;
      ticking = false;
    });
  });
}

function initCardTilt() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouch = window.matchMedia("(hover: none)").matches;
  if (reduceMotion || isTouch) return;

  document.querySelectorAll(".card-tilt").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(800px) rotateX(${y * -6}deg) rotateY(${x * 6}deg) translateY(-2px)`;
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "perspective(800px) rotateX(0) rotateY(0)";
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initWhatsappCtas();
  initWhatsappForm();
  initNavToggle();
  initScrollReveal();
  initParallax();
  initCardTilt();
});
