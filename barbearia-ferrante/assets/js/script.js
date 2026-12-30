/* ==========================================================================
   Configuração (o cliente edita aqui)
   ========================================================================== */

const WHATSAPP_NUMBER = "5511999999999"; // TODO: cliente troca pelo número real (DDI+DDD+número, só dígitos)
const NOME_NEGOCIO = "Ferrante Barbearia";

// Horário de funcionamento por dia da semana (0 = domingo … 6 = sábado). null = fechado.
const HORARIO_FUNCIONAMENTO = {
  0: null,
  1: ["09:00", "20:00"],
  2: ["09:00", "20:00"],
  3: ["09:00", "20:00"],
  4: ["09:00", "20:00"],
  5: ["09:00", "20:00"],
  6: ["08:00", "18:00"],
};

const INTERVALO_MIN = 30; // de quanto em quanto tempo começa um horário
const DIAS_DE_AGENDA = 45; // até quantos dias à frente dá para reservar
const ANTECEDENCIA_MIN = 30; // horários de hoje precisam começar pelo menos X minutos depois de agora
const POUCOS_HORARIOS = 3; // abaixo disso o dia ganha o marcador "últimos horários"

// TODO: o site é estático e não conhece a agenda real. Com true, parte dos horários aparece
// ocupada de forma realista (sempre igual para o mesmo dia/barbeiro), só para demonstração.
// Troque para false para mostrar todos os horários como livres; a confirmação é sempre pelo WhatsApp.
const SIMULAR_AGENDA_OCUPADA = true;

/* ==========================================================================
   Utilidades
   ========================================================================== */

const paraMinutos = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const formatarHora = (minutos) =>
  `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;

const formatarDuracao = (minutos) => {
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
};

const formatarPreco = (valor) => `R$ ${valor.toLocaleString("pt-BR")}`;

const isoDoDia = (data) =>
  `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;

const dataDoIso = (iso) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
};

const inicioDoDia = (data) => new Date(data.getFullYear(), data.getMonth(), data.getDate());

const capitalizar = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

const dataPorExtenso = (data) =>
  capitalizar(data.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }));

const primeiroNome = (nome) => nome.split(" ")[0];

// Hash simples e estável (FNV-1a) para a simulação de agenda ocupada.
const hash = (texto) => {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const linkWhatsapp = (mensagem) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensagem)}`;

/* ==========================================================================
   Dados (lidos do HTML: tabela de preços e cards dos barbeiros)
   ========================================================================== */

const lerServicos = () =>
  [...document.querySelectorAll("[data-servico]")].map((el) => ({
    id: el.dataset.servico,
    nome: el.dataset.nome,
    preco: Number(el.dataset.preco),
    duracao: Number(el.dataset.duracao),
  }));

const lerBarbeiros = () =>
  [...document.querySelectorAll("[data-barbeiro]")].map((el) => ({
    id: el.dataset.barbeiro,
    nome: el.dataset.nome,
    folga: el.dataset.folga === undefined ? null : Number(el.dataset.folga),
    iniciais: el.querySelector(".barbeiro__retrato span")?.textContent.trim() || el.dataset.nome.slice(0, 2),
    forte: el.querySelector(".barbeiro__forte")?.textContent.trim() || "",
  }));

/* ==========================================================================
   Agenda: disponibilidade
   ========================================================================== */

function criarAgenda(servicos, barbeiros) {
  const hoje = () => inicioDoDia(new Date());

  const limite = () => {
    const d = hoje();
    d.setDate(d.getDate() + DIAS_DE_AGENDA);
    return d;
  };

  const barbeiroAtende = (barbeiro, data) => Boolean(HORARIO_FUNCIONAMENTO[data.getDay()]) && barbeiro.folga !== data.getDay();

  const blocoOcupado = (barbeiroId, iso, minuto) => {
    if (!SIMULAR_AGENDA_OCUPADA) return false;
    const dia = dataDoIso(iso).getDay();
    let chance = 16;
    if (dia === 5 || dia === 6) chance += 10;
    if (minuto >= 17 * 60) chance += 8;
    return hash(`${iso}|${barbeiroId}|${minuto}`) % 100 < chance;
  };

  const livrePorTodoServico = (barbeiroId, iso, inicio, duracao) => {
    for (let m = inicio; m < inicio + duracao; m += INTERVALO_MIN) {
      if (blocoOcupado(barbeiroId, iso, m)) return false;
    }
    return true;
  };

  // Lista de horários do dia: { minuto, livre, barbeiro } (barbeiro = quem atende naquele horário)
  function horariosDoDia(data, servicoId, barbeiroId) {
    const expediente = HORARIO_FUNCIONAMENTO[data.getDay()];
    const servico = servicos.find((s) => s.id === servicoId) || servicos[0];
    if (!expediente || !servico) return [];

    const candidatos =
      barbeiroId && barbeiroId !== "qualquer"
        ? barbeiros.filter((b) => b.id === barbeiroId && barbeiroAtende(b, data))
        : barbeiros.filter((b) => barbeiroAtende(b, data));
    if (!candidatos.length) return [];

    const iso = isoDoDia(data);
    const [abre, fecha] = expediente.map(paraMinutos);
    const agora = new Date();
    const ehHoje = iso === isoDoDia(agora);
    const minimoHoje = agora.getHours() * 60 + agora.getMinutes() + ANTECEDENCIA_MIN;
    const lista = [];

    for (let m = abre; m + servico.duracao <= fecha; m += INTERVALO_MIN) {
      if (ehHoje && m < minimoHoje) continue;
      // Gira a ordem dos barbeiros para "qualquer um" não cair sempre no mesmo.
      const inicio = hash(`${iso}${m}`) % candidatos.length;
      const ordem = [...candidatos.slice(inicio), ...candidatos.slice(0, inicio)];
      const quem = ordem.find((b) => livrePorTodoServico(b.id, iso, m, servico.duracao));
      lista.push({ minuto: m, livre: Boolean(quem), barbeiro: quem ? quem.id : null });
    }
    return lista;
  }

  // "fechado" | "lotado" | "poucos" | "livre"
  function statusDoDia(data, servicoId, barbeiroId) {
    if (data < hoje() || data > limite()) return "fechado";
    const lista = horariosDoDia(data, servicoId, barbeiroId);
    if (!lista.length) return "fechado";
    const livres = lista.filter((h) => h.livre).length;
    if (!livres) return "lotado";
    return livres <= POUCOS_HORARIOS ? "poucos" : "livre";
  }

  function proximoLivre(servicoId, barbeiroId = "qualquer") {
    const data = hoje();
    for (let i = 0; i <= 14; i++) {
      const livre = horariosDoDia(data, servicoId, barbeiroId).find((h) => h.livre);
      if (livre) return { data: new Date(data), ...livre };
      data.setDate(data.getDate() + 1);
    }
    return null;
  }

  return { hoje, limite, horariosDoDia, statusDoDia, proximoLivre };
}

/* ==========================================================================
   Agendamento: formulário, calendário e comanda
   ========================================================================== */

function initAgendamento() {
  const form = document.querySelector("[data-agenda]");
  if (!form) return null;

  const servicos = lerServicos();
  const barbeiros = lerBarbeiros();
  const agenda = criarAgenda(servicos, barbeiros);

  const estado = { servico: null, barbeiro: null, data: null, hora: null, atendidoPor: null };
  let mesVisivel = new Date(agenda.hoje().getFullYear(), agenda.hoje().getMonth(), 1);

  const el = {
    opcoesServico: form.querySelector("[data-opcoes-servico]"),
    opcoesBarbeiro: form.querySelector("[data-opcoes-barbeiro]"),
    calMes: form.querySelector("[data-cal-mes]"),
    calDias: form.querySelector("[data-cal-dias]"),
    calAnterior: form.querySelector("[data-cal-anterior]"),
    calProximo: form.querySelector("[data-cal-proximo]"),
    horarios: form.querySelector("[data-horarios]"),
    nome: form.querySelector("#ag-nome"),
    telefone: form.querySelector("#ag-telefone"),
    obs: form.querySelector("#ag-obs"),
  };

  const servicoAtual = () => servicos.find((s) => s.id === estado.servico) || null;
  const barbeiroPorId = (id) => barbeiros.find((b) => b.id === id) || null;

  /* ---------- Opções de serviço e barbeiro ---------- */

  el.opcoesServico.innerHTML = servicos
    .map(
      (s) => `
      <label class="opcao">
        <input type="radio" name="servico" value="${s.id}">
        <span class="opcao__nome">${s.nome}</span>
        <span class="opcao__meta">${formatarDuracao(s.duracao)}</span>
        <span class="opcao__preco">${formatarPreco(s.preco)}</span>
      </label>`
    )
    .join("");

  el.opcoesBarbeiro.innerHTML =
    `
      <label class="opcao opcao--barbeiro opcao--qualquer">
        <input type="radio" name="barbeiro" value="qualquer">
        <span class="opcao__avatar" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="22" height="22"><rect x="11" y="2" width="10" height="28" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M11 9l10 5M11 16l10 5M11 23l10 5" stroke="currentColor" stroke-width="2"/></svg>
        </span>
        <span class="opcao__nome">Qualquer um</span>
        <span class="opcao__meta">Primeiro horário livre</span>
      </label>` +
    barbeiros
      .map(
        (b) => `
      <label class="opcao opcao--barbeiro">
        <input type="radio" name="barbeiro" value="${b.id}">
        <span class="opcao__avatar" aria-hidden="true">${b.iniciais}</span>
        <span class="opcao__nome">${b.nome}</span>
        <span class="opcao__meta">${b.forte}</span>
      </label>`
      )
      .join("");

  /* ---------- Calendário ---------- */

  function renderCalendario() {
    const hoje = agenda.hoje();
    const limite = agenda.limite();
    const ano = mesVisivel.getFullYear();
    const mes = mesVisivel.getMonth();

    el.calMes.textContent = mesVisivel.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    el.calAnterior.disabled = ano === hoje.getFullYear() && mes === hoje.getMonth();
    el.calProximo.disabled = ano > limite.getFullYear() || (ano === limite.getFullYear() && mes >= limite.getMonth());

    const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
    const diasNoMes = new Date(ano, mes + 1, 0).getDate();
    const hojeIso = isoDoDia(hoje);
    const servicoId = estado.servico || servicos[0]?.id;
    const barbeiroId = estado.barbeiro || "qualquer";

    let html = '<span class="dia dia--vazio"></span>'.repeat(primeiroDiaSemana);
    for (let d = 1; d <= diasNoMes; d++) {
      const data = new Date(ano, mes, d);
      const iso = isoDoDia(data);
      const status = agenda.statusDoDia(data, servicoId, barbeiroId);
      const indisponivel = status === "fechado" || status === "lotado";
      const classes = ["dia"];
      if (iso === hojeIso) classes.push("dia--hoje");
      if (status === "poucos") classes.push("dia--poucos");

      const descricao = {
        fechado: "sem atendimento",
        lotado: "sem horários livres",
        poucos: "últimos horários",
        livre: "horários livres",
      }[status];
      const rotulo = `${dataPorExtenso(data)}${iso === hojeIso ? ", hoje" : ""}, ${descricao}`;

      html += `<button type="button" class="${classes.join(" ")}" data-iso="${iso}" aria-label="${rotulo}" aria-pressed="${estado.data === iso}"${indisponivel ? " disabled" : ""}>${d}</button>`;
    }
    el.calDias.innerHTML = html;
  }

  el.calAnterior.addEventListener("click", () => {
    mesVisivel = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() - 1, 1);
    renderCalendario();
  });

  el.calProximo.addEventListener("click", () => {
    mesVisivel = new Date(mesVisivel.getFullYear(), mesVisivel.getMonth() + 1, 1);
    renderCalendario();
  });

  el.calDias.addEventListener("click", (e) => {
    const botao = e.target.closest("button.dia");
    if (!botao || botao.disabled) return;
    estado.data = botao.dataset.iso;
    estado.hora = null;
    estado.atendidoPor = null;
    atualizarTudo();
    el.calDias.querySelector(`[data-iso="${estado.data}"]`)?.focus();
  });

  // Setas do teclado navegam entre os dias disponíveis.
  el.calDias.addEventListener("keydown", (e) => {
    const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const passo = passos[e.key];
    const atual = e.target.closest("button.dia");
    if (!passo || !atual) return;
    e.preventDefault();
    const dias = [...el.calDias.querySelectorAll("button.dia")];
    let i = dias.indexOf(atual) + passo;
    while (i >= 0 && i < dias.length && dias[i].disabled) i += Math.sign(passo);
    dias[i]?.focus();
  });

  /* ---------- Horários ---------- */

  function renderHorarios() {
    if (!estado.data) {
      el.horarios.innerHTML = '<p class="horarios__vazio">Escolha o dia para ver os horários livres.</p>';
      return;
    }
    if (!estado.servico || !estado.barbeiro) {
      el.horarios.innerHTML = '<p class="horarios__vazio">Escolha o serviço e o barbeiro para ver os horários deste dia.</p>';
      return;
    }

    const lista = agenda.horariosDoDia(dataDoIso(estado.data), estado.servico, estado.barbeiro);
    if (!lista.some((h) => h.livre)) {
      const quem = estado.barbeiro === "qualquer" ? "" : ` com ${primeiroNome(barbeiroPorId(estado.barbeiro).nome)}`;
      el.horarios.innerHTML = `<p class="horarios__vazio">Nenhum horário livre neste dia${quem}. Escolha outro dia${quem ? ' ou marque com "Qualquer um"' : ""}.</p>`;
      return;
    }

    const grupos = [
      { nome: "Manhã", de: 0, ate: 12 * 60 },
      { nome: "Tarde", de: 12 * 60, ate: 18 * 60 },
      { nome: "Noite", de: 18 * 60, ate: 24 * 60 },
    ];

    el.horarios.innerHTML = grupos
      .map((g) => {
        const itens = lista.filter((h) => h.minuto >= g.de && h.minuto < g.ate);
        if (!itens.length) return "";
        const botoes = itens
          .map((h) => {
            const hora = formatarHora(h.minuto);
            if (!h.livre) {
              return `<label class="hora hora--ocupada"><input type="radio" name="hora" value="${h.minuto}" disabled aria-label="${hora}, ocupado">${hora}</label>`;
            }
            const marcado = estado.hora === h.minuto ? " checked" : "";
            return `<label class="hora"><input type="radio" name="hora" value="${h.minuto}" data-atendido-por="${h.barbeiro}"${marcado}>${hora}</label>`;
          })
          .join("");
        return `<div class="horarios__grupo" role="group" aria-label="${g.nome}"><p>${g.nome}</p><div class="horarios__lista">${botoes}</div></div>`;
      })
      .join("");
  }

  /* ---------- Comanda (resumo) ---------- */

  const resumo = Object.fromEntries(
    [...form.querySelectorAll("[data-resumo]")].map((dd) => [dd.dataset.resumo, dd])
  );

  function escreverResumo(chave, texto, vazio = false) {
    const dd = resumo[chave];
    if (!dd || dd.textContent === texto) return;
    dd.textContent = texto;
    dd.classList.toggle("is-vazio", vazio);
    dd.classList.remove("is-atualizado");
    void dd.offsetWidth; // reinicia a animação
    if (!vazio) dd.classList.add("is-atualizado");
  }

  function textoBarbeiro() {
    if (!estado.barbeiro) return null;
    if (estado.barbeiro !== "qualquer") return barbeiroPorId(estado.barbeiro).nome;
    return estado.atendidoPor ? `${barbeiroPorId(estado.atendidoPor).nome} (primeiro livre)` : "Qualquer um";
  }

  const telefoneValido = () => {
    const digitos = el.telefone.value.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    return digitos.length === 10 || digitos.length === 11;
  };

  const etapasFeitas = () => ({
    servico: Boolean(estado.servico),
    barbeiro: Boolean(estado.barbeiro),
    data: Boolean(estado.data),
    hora: estado.hora !== null,
    dados: el.nome.value.trim().length > 1 && telefoneValido(),
  });

  function atualizarResumo() {
    const servico = servicoAtual();
    escreverResumo("servico", servico ? servico.nome : "A escolher", !servico);
    const barbeiro = textoBarbeiro();
    escreverResumo("barbeiro", barbeiro || "A escolher", !barbeiro);
    escreverResumo("data", estado.data ? dataPorExtenso(dataDoIso(estado.data)) : "A escolher", !estado.data);
    escreverResumo("hora", estado.hora !== null ? formatarHora(estado.hora) : "A escolher", estado.hora === null);
    escreverResumo("duracao", servico ? formatarDuracao(servico.duracao) : "–", !servico);
    escreverResumo("total", servico ? formatarPreco(servico.preco) : "R$ 0", false);

    const feitas = etapasFeitas();
    Object.entries(feitas).forEach(([etapa, ok]) => {
      form.querySelector(`[data-etapa="${etapa}"]`)?.classList.toggle("is-feito", ok);
      const passo = form.querySelector(`[data-passo="${etapa}"]`);
      passo?.classList.toggle("is-feito", ok);
      if (ok) limparErro(etapa);
    });
  }

  function atualizarTudo() {
    // Se a troca de serviço/barbeiro tornou o dia ou o horário escolhido indisponível, limpa a escolha.
    if (estado.data) {
      const status = agenda.statusDoDia(dataDoIso(estado.data), estado.servico || servicos[0]?.id, estado.barbeiro || "qualquer");
      if (status === "fechado" || status === "lotado") {
        estado.data = null;
        estado.hora = null;
      }
    }
    if (estado.hora !== null && estado.data && estado.servico && estado.barbeiro) {
      const slot = agenda
        .horariosDoDia(dataDoIso(estado.data), estado.servico, estado.barbeiro)
        .find((h) => h.minuto === estado.hora && h.livre);
      if (slot) {
        estado.atendidoPor = slot.barbeiro;
      } else {
        estado.hora = null;
        estado.atendidoPor = null;
      }
    }
    renderCalendario();
    renderHorarios();
    atualizarResumo();
  }

  /* ---------- Eventos do formulário ---------- */

  form.addEventListener("change", (e) => {
    const { name, value } = e.target;
    if (name === "servico") estado.servico = value;
    if (name === "barbeiro") estado.barbeiro = value;
    if (name === "hora") {
      estado.hora = Number(value);
      estado.atendidoPor = e.target.dataset.atendidoPor || null;
      atualizarResumo();
      return;
    }
    if (name === "servico" || name === "barbeiro") atualizarTudo();
  });

  el.telefone.addEventListener("input", () => {
    let d = el.telefone.value.replace(/\D/g, "").slice(0, 11);
    if (d.length > 6) d = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
    else if (d.length > 2) d = `(${d.slice(0, 2)}) ${d.slice(2)}`;
    else if (d.length) d = `(${d}`;
    el.telefone.value = d;
  });

  [el.nome, el.telefone].forEach((campo) => {
    campo.addEventListener("input", () => {
      campo.removeAttribute("aria-invalid");
      form.querySelector(`[data-erro="${campo.name}"]`).hidden = true;
      atualizarResumo();
    });
  });

  /* ---------- Validação e envio ---------- */

  function mostrarErro(chave) {
    const msg = form.querySelector(`[data-erro="${chave}"]`);
    if (msg) msg.hidden = false;
    form.querySelector(`[data-passo="${chave}"]`)?.classList.add("is-erro");
  }

  function limparErro(chave) {
    const msg = form.querySelector(`[data-erro="${chave}"]`);
    if (msg) msg.hidden = true;
    form.querySelector(`[data-passo="${chave}"]`)?.classList.remove("is-erro");
  }

  function focarPasso(chave) {
    const alvos = {
      servico: () => form.querySelector('input[name="servico"]'),
      barbeiro: () => form.querySelector('input[name="barbeiro"]'),
      data: () => el.calDias.querySelector("button.dia:not(:disabled)"),
      hora: () => form.querySelector('input[name="hora"]:not(:disabled)'),
      nome: () => el.nome,
      telefone: () => el.telefone,
    };
    const passo = form.querySelector(`[data-passo="${chave}"]`) || form.querySelector('[data-passo="dados"]');
    passo.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    alvos[chave]?.()?.focus({ preventScroll: true });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const problemas = [];
    if (!estado.servico) problemas.push("servico");
    if (!estado.barbeiro) problemas.push("barbeiro");
    if (!estado.data) problemas.push("data");
    if (estado.hora === null) problemas.push("hora");
    if (el.nome.value.trim().length < 2) problemas.push("nome");
    if (!telefoneValido()) problemas.push("telefone");

    problemas.forEach((p) => {
      mostrarErro(p);
      if (p === "nome" || p === "telefone") el[p].setAttribute("aria-invalid", "true");
    });

    if (problemas.length) {
      focarPasso(problemas[0]);
      return;
    }

    const servico = servicoAtual();
    const data = dataDoIso(estado.data);
    const diaMes = data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    const diaSemana = data.toLocaleDateString("pt-BR", { weekday: "long" });
    const barbeiro =
      estado.barbeiro === "qualquer"
        ? `Qualquer um (o site sugeriu ${barbeiroPorId(estado.atendidoPor).nome})`
        : barbeiroPorId(estado.barbeiro).nome;
    const obs = el.obs.value.trim();

    const linhas = [
      `Olá! Quero agendar um horário na ${NOME_NEGOCIO}.`,
      "",
      `*Serviço:* ${servico.nome} (${formatarPreco(servico.preco)}, ${formatarDuracao(servico.duracao)})`,
      `*Barbeiro:* ${barbeiro}`,
      `*Dia:* ${diaSemana}, ${diaMes}`,
      `*Horário:* ${formatarHora(estado.hora)}`,
      `*Nome:* ${el.nome.value.trim()}`,
      `*WhatsApp:* ${el.telefone.value.trim()}`,
    ];
    if (obs) linhas.push(`*Observação:* ${obs}`);
    linhas.push("", "Podem confirmar?");

    window.open(linkWhatsapp(linhas.join("\n")), "_blank", "noopener");
  });

  /* ---------- API para os atalhos da página ---------- */

  function selecionar(name, value) {
    const input = form.querySelector(`input[name="${name}"][value="${value}"]`);
    if (!input) return;
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function preencherHorario({ servico, barbeiro, data, minuto }) {
    selecionar("servico", servico);
    selecionar("barbeiro", barbeiro);
    estado.data = isoDoDia(data);
    estado.hora = minuto;
    mesVisivel = new Date(data.getFullYear(), data.getMonth(), 1);
    atualizarTudo();
  }

  renderCalendario();
  atualizarResumo();

  return { agenda, barbeiros, selecionar, preencherHorario, focarNome: () => focarPasso("nome") };
}

/* ==========================================================================
   Atalhos: "Agendar corte", "Agendar com Diego", próxima cadeira livre
   ========================================================================== */

function initAtalhos(api) {
  if (!api) return;

  document.addEventListener("click", (e) => {
    const servico = e.target.closest("[data-agendar-servico]");
    const barbeiro = e.target.closest("[data-agendar-barbeiro]");
    if (servico) api.selecionar("servico", servico.dataset.agendarServico);
    if (barbeiro) api.selecionar("barbeiro", barbeiro.dataset.agendarBarbeiro);
  });

  const ticket = document.querySelector("[data-proximo]");
  if (!ticket) return;

  const proximo = api.agenda.proximoLivre("corte");
  if (!proximo) return;

  const hoje = api.agenda.hoje();
  const amanha = new Date(hoje);
  amanha.setDate(amanha.getDate() + 1);
  const iso = isoDoDia(proximo.data);
  const quando =
    iso === isoDoDia(hoje)
      ? "Hoje"
      : iso === isoDoDia(amanha)
        ? "Amanhã"
        : capitalizar(proximo.data.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric" }).replace(".", ""));
  const barbeiro = api.barbeiros.find((b) => b.id === proximo.barbeiro);
  const hora = formatarHora(proximo.minuto);

  ticket.querySelector("[data-proximo-hora]").textContent = `${quando}, ${hora}`;
  ticket.querySelector("[data-proximo-detalhe]").textContent = `Corte com ${barbeiro.nome}.`;
  const botao = ticket.querySelector("[data-proximo-botao]");
  botao.textContent = `Reservar às ${hora}`;
  botao.addEventListener("click", (e) => {
    e.preventDefault();
    api.preencherHorario({ servico: "corte", barbeiro: barbeiro.id, data: proximo.data, minuto: proximo.minuto });
    api.focarNome();
  });
}

/* ==========================================================================
   Links de WhatsApp, menu, cabeçalho, parallax e revelação
   ========================================================================== */

function initLinksWhatsapp() {
  document.querySelectorAll("[data-wpp]").forEach((link) => {
    link.href = linkWhatsapp(link.dataset.wppMsg || `Olá! Vim pelo site da ${NOME_NEGOCIO}.`);
  });
}

function initMenu() {
  const botao = document.querySelector("[data-menu-botao]");
  const menu = document.querySelector("[data-menu]");
  const topo = document.querySelector("[data-topo]");
  if (!botao || !menu) return;

  const alternar = (abrir) => {
    botao.setAttribute("aria-expanded", String(abrir));
    botao.querySelector(".sr-only").textContent = abrir ? "Fechar menu" : "Abrir menu";
    menu.classList.toggle("is-aberto", abrir);
    topo.classList.toggle("is-aberto", abrir);
  };

  botao.addEventListener("click", () => alternar(botao.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", (e) => {
    if (e.target.closest("a")) alternar(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && botao.getAttribute("aria-expanded") === "true") {
      alternar(false);
      botao.focus();
    }
  });
}

function initRolagem() {
  const topo = document.querySelector("[data-topo]");
  const fundo = document.querySelector("[data-parallax]");
  const semMovimento = matchMedia("(prefers-reduced-motion: reduce)");
  let agendado = false;

  const atualizar = () => {
    agendado = false;
    const y = window.scrollY;
    topo?.classList.toggle("is-rolado", y > 24);
    if (fundo && !semMovimento.matches && window.innerWidth >= 768 && y < window.innerHeight * 1.2) {
      fundo.style.transform = `translate3d(0, ${y * 0.25}px, 0)`;
    }
  };

  window.addEventListener(
    "scroll",
    () => {
      if (!agendado) {
        agendado = true;
        requestAnimationFrame(atualizar);
      }
    },
    { passive: true }
  );
  atualizar();
}

function initRevelar() {
  const alvos = document.querySelectorAll(".secao__cabeca, .barbeiro, .depoimento");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;

  const observador = new IntersectionObserver(
    (entradas) => {
      entradas.forEach((entrada) => {
        if (entrada.isIntersecting) {
          entrada.target.classList.add("is-visible");
          observador.unobserve(entrada.target);
        }
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
  );

  alvos.forEach((alvo) => {
    alvo.classList.add("revelar");
    observador.observe(alvo);
  });
}

function initAno() {
  document.querySelectorAll("[data-ano]").forEach((el) => {
    el.textContent = new Date().getFullYear();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initLinksWhatsapp();
  initMenu();
  initRolagem();
  initRevelar();
  initAno();
  initAtalhos(initAgendamento());
});
