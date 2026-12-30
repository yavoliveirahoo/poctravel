// Importador de roteiros do Bolso Viagem.
// Transforma planilha, PDF ou foto em uma lista de paradas. Tudo roda no celular.
// Cada parada: { data, hora, titulo, obs, endereco, ingresso, pessoas, refeicao, estacionamento, pago, tipo }
(function (raiz) {
  'use strict';

  const semAcento = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pad = n => String(n).padStart(2, '0');
  const limpar = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  // ---------- Datas ----------
  const MES = { jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12 };
  const NOME_MES = '(jan(?:eiro|uary)?|fev(?:ereiro)?|feb(?:ruary)?|mar(?:co|ch)?|abr(?:il)?|apr(?:il)?|mai(?:o)?|may|jun(?:ho|e)?|jul(?:ho|y)?|ago(?:sto)?|aug(?:ust)?|set(?:embro)?|sep(?:t(?:ember)?)?|out(?:ubro)?|oct(?:ober)?|nov(?:embro|ember)?|dez(?:embro)?|dec(?:ember)?)';
  const SEMANA = '(?:domingo|segunda(?:[- ]feira)?|terca(?:[- ]feira)?|quarta(?:[- ]feira)?|quinta(?:[- ]feira)?|sexta(?:[- ]feira)?|sabado|sunday|monday|tuesday|wednesday|thursday|friday|saturday|dom|seg|ter|qua|qui|sex|sab|sun|mon|tue|wed|thu|fri|sat)';
  const RE_SEMANA = new RegExp('^\\(?' + SEMANA + '\\b\\.?\\)?[\\s,:–-]*');

  function iso(y, m, d) {
    const x = new Date(y, m - 1, d);
    return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
  }
  function somarDias(s, n) {
    const [y, m, d] = s.split('-').map(Number);
    const x = new Date(y, m - 1, d + n);
    return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  }
  const dentro = (s, v) => !!s && s >= v.inicio && s <= v.fim;
  // Sem ano no texto: usa o ano da viagem (cobre viagens que viram o ano)
  function comAno(m, d, v) {
    const anos = [...new Set([+v.inicio.slice(0, 4), +v.fim.slice(0, 4)])];
    const ops = anos.map(y => iso(y, m, d)).filter(Boolean);
    return ops.find(o => dentro(o, v)) || ops[0] || null;
  }

  // Lê uma data no começo do texto. Devolve { data, resto } ou null.
  function dataNoInicio(texto, v) {
    const orig = limpar(texto).replace(/^[•◦○·▪●*#>|_—–-]+\s*/, '');
    const t = semAcento(orig);
    if (t.length !== orig.length) return null;
    let i = 0;
    const s = t.match(RE_SEMANA);
    if (s) i = s[0].length;
    const c = t.slice(i);
    const fim = n => orig.slice(i + n).replace(new RegExp('^\\s*\\(?' + SEMANA + '\\b\\.?\\)?', 'i'), '').replace(/^[\s,:;.)|–-]+/, '').trim();
    let m;
    if ((m = c.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/))) {
      const d = iso(+m[1], +m[2], +m[3]);
      return d && { data: d, resto: fim(m[0].length) };
    }
    if ((m = c.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/))) {
      const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
      const a = iso(y, +m[2], +m[1]), b = iso(y, +m[1], +m[2]);
      const d = dentro(a, v) ? a : dentro(b, v) ? b : a || b;
      return d && { data: d, resto: fim(m[0].length) };
    }
    if ((m = c.match(/^(\d{1,2})\/(\d{1,2})(?![\d/])/))) {
      const a = comAno(+m[2], +m[1], v), b = comAno(+m[1], +m[2], v);
      const d = dentro(a, v) ? a : dentro(b, v) ? b : a || b;
      return d && { data: d, resto: fim(m[0].length) };
    }
    if ((m = c.match(new RegExp('^(?:dia\\s+)?(\\d{1,2})(?:o|º)?\\s*(?:de\\s+|[/-]\\s*)?' + NOME_MES + '\\b\\.?(?:\\s*(?:de|,|/|-)?\\s*(\\d{4}))?')))) {
      const mes = MES[m[2].slice(0, 3)];
      const d = m[3] ? iso(+m[3], mes, +m[1]) : comAno(mes, +m[1], v);
      return d && { data: d, resto: fim(m[0].length) };
    }
    if ((m = c.match(new RegExp('^' + NOME_MES + '\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])(?:\\s*,?\\s*(\\d{4}))?')))) {
      const mes = MES[m[1].slice(0, 3)];
      const d = m[3] ? iso(+m[3], mes, +m[2]) : comAno(mes, +m[2], v);
      return d && { data: d, resto: fim(m[0].length) };
    }
    // "Dia 2", "Day 2": pode ser o segundo dia da viagem ou o dia 2 do mês.
    if ((m = c.match(/^(?:dia|day)\s*(\d{1,2})(?!\d)/))) {
      const d = diaSolto(+m[1], v);
      if (d) {
        const resto = fim(m[0].length);
        const outra = dataNoInicio(resto, v);           // "Dia 2 - 14/03 SeaWorld"
        return outra || { data: d, resto };
      }
    }
    // "dom 14"
    if (s && (m = c.match(/^(\d{1,2})(?![\dh/.]|[:,]\d)/))) {
      const d = diaDoMes(+m[1], v);
      if (d) return { data: d, resto: fim(m[0].length) };
    }
    return null;
  }
  function diaDoMes(n, v) {
    for (let d = v.inicio; d <= v.fim; d = somarDias(d, 1)) if (+d.slice(8) === n) return d;
    return null;
  }
  function diaSolto(n, v) {
    const total = Math.round((Date.parse(v.fim) - Date.parse(v.inicio)) / 86400000) + 1;
    if (n >= 1 && n <= total) return somarDias(v.inicio, n - 1);
    return diaDoMes(n, v);
  }

  // ---------- Horas ----------
  const RE_HORA = /^(?:as\s+)?(\d{1,2})(?:\s*(?::|h)\s*([0-5]\d)(?!\d)(?::[0-5]\d)?\s*(?:min|h|hrs)?|\s*(?:h(?:oras|rs)?\b))?\s*(a\.?m\.?|p\.?m\.?)?(?![a-z0-9])/;
  function horaNoInicio(texto) {
    const orig = limpar(texto).replace(/^[•◦○·▪●*#>|_—–-]+\s*/, '');
    const t = semAcento(orig);
    if (t.length !== orig.length) return null;
    const m = t.match(RE_HORA);
    if (!m) return null;
    const marcado = /[:h]/.test(m[0]) || m[3];
    if (!marcado) return null;
    let h = +m[1];
    const min = m[2] ? +m[2] : 0;
    if (m[3]) h = (h % 12) + (m[3][0] === 'p' ? 12 : 0);
    if (h > 23) return null;
    let resto = orig.slice(m[0].length);
    // Faixa de horário: "7h–7h30", "08:00 às 12:00"
    const f = semAcento(resto).match(/^\s*(?:-|–|—|a|as|ate|to)\s*(?=\d)/);
    if (f && semAcento(resto).length === resto.length) {
      const depois = resto.slice(f[0].length);
      const m2 = semAcento(depois).match(RE_HORA);
      if (m2 && (/[:h]/.test(m2[0]) || m2[3])) resto = depois.slice(m2[0].length);
    }
    return { hora: `${pad(h)}:${pad(min)}`, resto: resto.replace(/^[\s,:;.)|–—-]+/, '').trim() };
  }

  // ---------- Valores ----------
  function numero(txt) {
    let t = String(txt).replace(/[^\d.,]/g, '');
    if (!t) return null;
    const m = t.match(/^(.*)[.,](\d{1,2})$/);
    if (m) t = m[1].replace(/[.,]/g, '') + '.' + m[2];
    else t = t.replace(/[.,]/g, '');
    const n = parseFloat(t);
    return isFinite(n) ? n : null;
  }
  const NUM = '\\d{1,3}(?:[.,\\s]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?';
  const RE_PRECO = () => new RegExp(
    '(?:US\\s?\\$|USS|U\\$|R\\s?\\$|CA\\s?\\$|C\\s?\\$|A\\s?\\$|\\$|€|£|\\bUSD|\\bCAD|\\bBRL|\\bEUR)\\s*(' + NUM + ')(?![\\d:])' +
    '|(?<![\\d:.,])(' + NUM + ')\\s*(?:US\\$|USD\\b|CAD\\b|BRL\\b|EUR\\b|€|d[oó]lares|reais|euros)', 'gi');
  const TIPOS_PRECO = [
    ['estacionamento', /estacion|parking|\bvaga\b|\bpark(?:ing)? fee/],
    ['refeicao', /almoc|jantar|\bcafe\b|cafe da manha|lanche|refei|comida|restaurante|aliment|\blunch|\bdinner|\bbreakfast|\bmeal|\bfood|\bsnack/],
    ['ingresso', /ingress|ticket|entrada|admiss|pulseira|passe\b|bilhete|\bpass\b/]
  ];
  function classificar(txt) {
    const t = semAcento(txt);
    const a = TIPOS_PRECO.map(([k, re]) => [k, t.search(re)]).filter(x => x[1] >= 0);
    if (!a.length) return null;
    return a.sort((x, y) => y[1] - x[1])[0][0];     // a palavra mais perto do preço
  }
  const RE_PAGO = /\b(ja (?:foi |esta )?(?:pago|comprad|compramos)|ja pag|comprado|pago|paga|prepaid|already paid|paid)\b|ja comprad/;

  // Tira os preços de um texto e diz a que cada um se refere
  function extrairPrecos(texto) {
    const achados = [];
    const re = RE_PRECO();
    let m;
    while ((m = re.exec(texto))) achados.push({ i: m.index, f: re.lastIndex, v: numero(m[1] || m[2]) });
    const r = { ingresso: 0, refeicao: 0, estacionamento: 0, pessoas: 1, texto };
    if (!achados.length) return r;
    achados.forEach((a, n) => {
      if (a.v == null) return;
      const antes = texto.slice(n ? achados[n - 1].f : 0, a.i);
      const depois = texto.slice(a.f, n + 1 < achados.length ? achados[n + 1].i : texto.length);
      const logo = depois.split(/[,;|/(+]|\s[-–]\s|\be\b/)[0];
      const k = classificar(antes) || classificar(logo) || classificar(texto) || 'ingresso';
      const cada = /^\s*(?:\/|por|cada|each|per|p\/)\s*(?:pessoa|person|cada|pax|adult)?/i.test(depois) && /pessoa|person|cada|each|pax|adult|^\s*p\//i.test(depois.slice(0, 18));
      const qtd = antes.match(/(\d{1,2})\s*(?:x|×|ingressos?|tickets?|pulseiras?|pessoas?)\s*(?:de|a|por|,)?\s*$/i);
      if (k === 'ingresso' && qtd && +qtd[1] > 0) { r.pessoas = +qtd[1]; r.ingresso += a.v; }
      else r[k] += a.v;
      if (k === 'ingresso' && cada) r.cada = true;
    });
    // Texto sem os preços
    let t = '', p = 0;
    achados.forEach(a => { t += texto.slice(p, a.i); p = a.f; });
    t += texto.slice(p);
    r.texto = limpar(t.replace(/\(\s*\)/g, ' ').replace(/\s+([,;.)])/g, '$1').replace(/([,;:–-]\s*)+$/g, ''))
      .replace(/[\s,;:|–—-]+$/, '').replace(/\s*\(\s*$/, '').trim();
    return r;
  }

  // ---------- Tipo da parada (define o ícone) ----------
  function tipoDaParada(p) {
    const t = semAcento(p.titulo);
    if (/\b(voo|flight|aeroporto|airport|embarque|desembarque|lax|yvr|chegada no|pouso)\b/.test(t) && !/hotel/.test(t)) return 'aviao';
    if (/\ba pe\b|caminh|\bwalk(ing)?\b/.test(t)) return 'lugar';
    if (/hotel|check.?in|check.?out|hosped|airbnb|pousada/.test(t) && !/jantar|almoc|cafe/.test(t)) return 'cama';
    if (/almoc|jantar|\bcafe\b|lanche|refei|restaurante|lunch|dinner|breakfast/.test(t)) return 'refeicao';
    if (/estacion|parking/.test(t)) return 'estacionamento';
    if (/\b(carro|dirigir|sair de|saida|saindo|voltar|volta|retorno|uber|onibus|trem|metro|transfer)\b|^drive\b/.test(t)) return 'carro';
    if (p.ingresso || p.pago || /ingress|ticket|parque|studios|disney|museu|show/.test(t)) return 'ingresso';
    if (p.refeicao) return 'refeicao';
    if (p.estacionamento) return 'estacionamento';
    return 'lugar';
  }
  function finalizar(p) {
    p.titulo = limpar(p.titulo).replace(/^[\s,:;|–—-]+|[\s,:;|–—-]+$/g, '').replace(/([^.])\.$/, '$1').slice(0, 120);
    p.titulo = p.titulo.charAt(0).toUpperCase() + p.titulo.slice(1);
    p.obs = limpar(p.obs).slice(0, 600);
    p.endereco = limpar(p.endereco).slice(0, 160);
    ['ingresso', 'refeicao', 'estacionamento'].forEach(k => { p[k] = Math.round((p[k] || 0) * 100) / 100; });
    p.pessoas = p.pessoas > 0 ? Math.min(99, Math.round(p.pessoas)) : 1;
    p.tipo = tipoDaParada(p);
    return p;
  }
  const nova = () => ({ data: null, hora: '', titulo: '', obs: '', endereco: '', ingresso: 0, pessoas: 1, refeicao: 0, estacionamento: 0, pago: false });

  // ---------- Tabelas (planilha, ou PDF e foto com colunas) ----------
  const COLUNAS = [
    ['pago', /^(ja )?(pago|comprado|paid)\b|ja pag|ja comprad|^status/],
    ['pessoas', /^(n[ºo.]? (de )?)?(pessoas|pax|people|qtd|quantidade)\b/],
    ['estacionamento', /estacion|parking/],
    ['refeicao', /refei|aliment|comida|almoco|jantar|meal|food/],
    ['ingresso', /ingress|ticket|entrada|admiss/],
    ['endereco', /endereco|address|localizacao|location|maps/],
    ['hora', /^(hora|horario|time|inicio|start|saida)/],
    ['data', /^(data|date|dia|day)\b/],
    ['titulo', /atrac|atividade|passeio|programa|parada|evento|^o que|roteiro|titulo|activity|attraction|place|^local\b|^lugar|^onde/],
    ['obs', /^obs|observ|nota|detalhe|descri|coment|dica|note|detail|comment|info/],
    ['preco', /preco|valor|custo|price|cost|total|estimativa|gasto/]
  ];
  function lerCabecalho(linha) {
    const mapa = {};
    let n = 0;
    linha.forEach((c, i) => {
      const t = semAcento(limpar(typeof c === 'object' && c ? c.w : c));
      if (!t || t.length > 40) return;
      const achou = COLUNAS.find(([k, re]) => mapa[k] == null && re.test(t));
      if (achou) { mapa[achou[0]] = i; n++; if (achou[0] === 'ingresso') mapa.cada = /pessoa|cada|person|each|unit/.test(t); }
    });
    // "Descrição" sozinha faz o papel de título
    if (mapa.titulo == null && mapa.obs != null) { mapa.titulo = mapa.obs; delete mapa.obs; }
    return n >= 2 && mapa.titulo != null && (mapa.data != null || mapa.hora != null || n >= 3) ? mapa : null;
  }

  // Célula: { v: valor cru, w: texto formatado }
  const cel = (l, i) => (i == null || !l[i] ? { v: null, w: '' } : l[i]);
  function celData(c, v) {
    if (typeof c.v === 'number') {
      if (c.v > 20000 && c.v < 80000) {
        const d = new Date(Math.round((Math.floor(c.v) - 25569) * 86400000));
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      }
      if (Number.isInteger(c.v) && c.v >= 1 && c.v <= 31) return diaDoMes(c.v, v) || diaSolto(c.v, v);
      return null;
    }
    const t = limpar(c.w);
    if (/^\d{1,2}$/.test(t)) return diaDoMes(+t, v) || diaSolto(+t, v);
    const r = dataNoInicio(t, v);
    return r && r.data;
  }
  function celHora(c) {
    if (typeof c.v === 'number') {
      const fr = c.v % 1;
      if (fr > 0 || c.v === 0) {
        const min = Math.round(fr * 1440) % 1440;
        return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
      }
      return c.v >= 1 && c.v <= 23 ? `${pad(c.v)}:00` : '';
    }
    const r = horaNoInicio(c.w);
    return r ? r.hora : '';
  }
  function celValor(c) {
    if (typeof c.v === 'number') return Math.max(0, c.v);
    const m = limpar(c.w).match(new RegExp(NUM));
    return m ? numero(m[0]) || 0 : 0;
  }
  const RE_TOTAL = /^(sub)?total\b|^soma\b|^total geral/;

  function lerTabela(linhas, v, op) {
    op = op || {};
    let mapa = null, ini = 0;
    for (let i = 0; i < Math.min(linhas.length, 25) && !mapa; i++) {
      mapa = lerCabecalho(linhas[i]);
      ini = i + 1;
    }
    if (!mapa) return null;
    const itens = [];
    let dia = op.dia || null, ant = null;
    linhas.slice(ini).forEach(l => {
      if (!l.some(c => c && limpar(c.w))) return;
      if (lerCabecalho(l)) return;                       // cabeçalho repetido na outra página
      const cheias = l.filter(c => c && limpar(c.w));
      // Linha só com a data ("14/03 SeaWorld") separando os dias
      if (cheias.length === 1) {
        const r = dataNoInicio(cheias[0].w, v);
        if (r) { dia = r.data; ant = null; return; }
      }
      const d = mapa.data != null ? celData(cel(l, mapa.data), v) : null;
      if (d) dia = d;
      const p = nova();
      p.data = dia;
      p.hora = mapa.hora != null ? celHora(cel(l, mapa.hora)) : '';
      p.titulo = limpar(cel(l, mapa.titulo).w);
      p.obs = limpar(cel(l, mapa.obs).w);
      p.endereco = limpar(cel(l, mapa.endereco).w);
      if (RE_TOTAL.test(semAcento(p.titulo)) || cheias.some(c => RE_TOTAL.test(semAcento(limpar(c.w))))) return;
      const temValor = ['ingresso', 'refeicao', 'estacionamento', 'preco'].some(k => mapa[k] != null && celValor(cel(l, mapa[k])) > 0);
      // Texto quebrado em duas linhas (PDF e foto)
      if (op.quebrada && ant && !d && !p.hora && !temValor && mapa.hora != null && ant.hora) {
        if (p.titulo) ant.titulo += ' ' + p.titulo;
        if (p.obs) ant.obs += ' ' + p.obs;
        if (p.endereco) ant.endereco += ' ' + p.endereco;
        return;
      }
      if (!p.hora) {
        const h = horaNoInicio(p.titulo);
        if (h && h.resto) { p.hora = h.hora; p.titulo = h.resto; }
      }
      ['ingresso', 'refeicao', 'estacionamento'].forEach(k => { p[k] = celValor(cel(l, mapa[k])); });
      const q = mapa.pessoas != null ? celValor(cel(l, mapa.pessoas)) : 0;
      if (q && mapa.cada) p.pessoas = q;
      if (mapa.preco != null) {
        const x = celValor(cel(l, mapa.preco));
        if (x && !p.ingresso && !p.refeicao && !p.estacionamento) {
          p[classificar(p.titulo) || classificar(p.obs) || 'ingresso'] = x;
        }
      }
      const pg = semAcento(limpar(cel(l, mapa.pago).w));
      p.pago = mapa.pago != null ? /^(s|sim|x|ok|yes|y|true|verdadeiro|✓|✔)$/.test(pg) || (RE_PAGO.test(pg) && !/^nao|a pagar/.test(pg))
        : RE_PAGO.test(semAcento(p.obs)) || RE_PAGO.test(semAcento([mapa.ingresso, mapa.preco].map(i => cel(l, i).w).join(' ')));
      if (!p.titulo) {
        if (!p.obs && !temValor) return;
        p.titulo = p.obs || (p.refeicao ? 'Refeição' : p.estacionamento ? 'Estacionamento' : 'Parada');
        if (p.titulo === p.obs) p.obs = '';
      }
      itens.push(p);
      ant = p;
    });
    return itens.map(finalizar);
  }

  // Sobras como "3 ingressos, estacionamento" depois de tirar os preços não dizem nada
  const RE_ROTULOS = /^(?:[\s,;:.+()–—-]|\d+|x|e|ou|por|pessoa|cada|total|ingressos?|tickets?|entradas?|refei[cç](?:[aã]o|[oõ]es)|estacionamento|parking|pre[cç]o|valor|custo|estimativa)*$/i;
  const tirarRotulos = t => (RE_ROTULOS.test(t) ? '' : t);

  // ---------- Texto corrido ----------
  // Junta as linhas quebradas de cada tópico, quando o texto é feito de tópicos com hora ("• 7h00: sair do hotel")
  const RE_MARCA = /^[•◦○·▪●*—–-]\s*/;
  function arrumarLinhas(linhas, v) {
    const ls = linhas.map(l => (typeof l === 'string' ? { t: l } : l)).map(l => ({ ...l, t: limpar(l.t) })).filter(l => l.t && !/^\d{1,3}\s+\/\s+\d{1,3}$/.test(l.t))
      .map(l => ({ ...l, marca: RE_MARCA.test(l.t), dia: !!dataNoInicio(l.t, v) }));
    // Título comprido, quebrado em duas linhas
    for (let i = ls.length - 1; i > 0; i--) {
      if (ls[i].titulo && ls[i - 1].titulo && !ls[i].dia && !horaNoInicio(ls[i].t)) { ls[i - 1].t += ' ' + ls[i].t; ls.splice(i, 1); }
    }
    const topicos = ls.filter(l => l.marca && !l.dia && horaNoInicio(l.t)).length;
    if (topicos < 3) return { ls, topicos: false };
    const diasSoltos = ls.filter(l => l.dia && !l.marca).length;
    const saida = [];
    ls.forEach(l => {
      const u = saida[saida.length - 1];
      if (!l.marca && !l.dia && !l.titulo && u && u.marca) { u.t += ' ' + l.t; return; }
      saida.push({ ...l });
    });
    // Se os dias são títulos, uma data dentro de um tópico é só um comentário
    return { ls: saida.map(l => ({ ...l, comentario: l.marca && l.dia && diasSoltos > 1 })), topicos: true };
  }

  function lerTexto(linhas, v, op) {
    const arr = arrumarLinhas(linhas, v);
    let notas = [];
    const itens = [];
    let dia = (op && op.dia) || null, tituloDia = '', doDia = 0, atual = null;
    const fecharDia = () => {
      if (dia && tituloDia && !doDia && !(arr.topicos && itens.some(p => p.data === dia && p.hora))) {   // dia que só tem título
        const e = extrairPrecos(tituloDia);
        itens.push(Object.assign(nova(), { data: dia, titulo: e.texto, ingresso: e.ingresso, pessoas: e.pessoas, refeicao: e.refeicao, estacionamento: e.estacionamento, pago: RE_PAGO.test(semAcento(tituloDia)), obs: notas.join(' ') }));
      }
      notas = [];
    };
    const criar = (hora, resto) => {
      const e = extrairPrecos(resto);
      const p = Object.assign(nova(), { data: dia, hora, titulo: e.texto, ingresso: e.ingresso, pessoas: e.pessoas, refeicao: e.refeicao, estacionamento: e.estacionamento });
      p.pago = RE_PAGO.test(semAcento(resto));
      // "SeaWorld - chegar cedo" ou "SeaWorld (chegar cedo)"
      const c = p.titulo.match(/^(.{3,60}?)\s*(?:\s[–—-]\s|:\s|\((?=.{4,}\)$)|\.\s|;\s)(.+)$/);
      if (c) { p.titulo = c[1]; p.obs = c[2].replace(/\)$/, ''); }
      else if (p.titulo.length > 60 && p.titulo.includes(', ')) {
        const k = p.titulo.indexOf(', ');
        p.obs = p.titulo.slice(k + 2); p.titulo = p.titulo.slice(0, k);
      }
      p.obs = tirarRotulos(p.obs);
      if (e.ingresso || e.refeicao || e.estacionamento) {
        const k = p.titulo.search(/[,;+(]/);
        if (k > 2 && !tirarRotulos(p.titulo.slice(k))) p.titulo = p.titulo.slice(0, k);
      }
      if (arr.topicos && !doDia && tituloDia) notas.unshift(tituloDia.replace(/\.?$/, '.'));
      if (notas.length) { p.obs = [p.obs, ...notas].filter(Boolean).join(' '); notas = []; }
      itens.push(p); atual = p; doDia++;
    };
    arr.ls.forEach(bruta => {
      const l = bruta.t;
      if (bruta.comentario) return;
      // Título de outra seção ("O que falta conferir"): o dia acabou
      if (bruta.titulo && !bruta.dia && !horaNoInicio(l) && !(dia && !tituloDia && !doDia)) { fecharDia(); dia = null; tituloDia = ''; doDia = 0; atual = null; return; }
      if (!l || /^(p[aá]gina|page)\s*\d+|^\d{1,3}(\s*(de|of)\s*\d{1,3})?$/i.test(l)) return;
      const marcador = /^[•◦○·▪●*—–-]\s*/.test(l);
      const d = dataNoInicio(l, v);
      if (d) {
        const h = horaNoInicio(d.resto);
        if (d.data !== dia) { fecharDia(); dia = d.data; tituloDia = ''; doDia = 0; atual = null; }
        if (h && h.resto) criar(h.hora, h.resto);
        // "13 a 20 de março": é o período da viagem, não um dia
        else if (/^(a|ate|to|until)\s+\d/.test(semAcento(d.resto))) { dia = null; }
        else tituloDia = d.resto;
        return;
      }
      if (/^\W*\d{1,2}\s*(?:a|ate|to|-|–)\s*\d{1,2}\s+(?:de\s+)?[a-z]{3,}/.test(semAcento(l)) && !horaNoInicio(l)) return;
      const h = horaNoInicio(l);
      if (h && h.resto) { criar(h.hora, h.resto); return; }
      if (h) { atual = Object.assign(nova(), { data: dia, hora: h.hora }); itens.push(atual); doDia++; return; }
      const e = extrairPrecos(l);
      const temPreco = e.ingresso || e.refeicao || e.estacionamento;
      if (RE_TOTAL.test(semAcento(l.replace(/^[•◦○·▪●*—–-]\s*/, '')))) return;
      if (atual && !atual.titulo) { atual.titulo = e.texto; ['ingresso', 'refeicao', 'estacionamento'].forEach(k => { atual[k] += e[k]; }); atual.pessoas = e.pessoas; return; }
      const sobra = tirarRotulos(e.texto.replace(/^[•◦○·▪●*—–-]\s*/, ''));
      if (temPreco && atual && (!marcador || !sobra)) {
        ['ingresso', 'refeicao', 'estacionamento'].forEach(k => { atual[k] += e[k]; });
        if (e.pessoas > 1) atual.pessoas = e.pessoas;
        if (sobra) atual.obs += (atual.obs ? '. ' : '') + sobra;
        return;
      }
      // Tópico sem hora no meio de tópicos com hora: é observação da parada
      if (dia && arr.topicos && !temPreco) {
        const nota = l.replace(RE_MARCA, '');
        if (atual) atual.obs += (atual.obs ? ' ' : '') + nota;
        else notas.push(nota);
        return;
      }
      if (!dia) return;                                  // capa e introdução, antes do primeiro dia
      if (temPreco || marcador || !atual) {
        if (!temPreco && !marcador && !tituloDia && !doDia) { tituloDia = l; return; }
        criar('', l.replace(/^[•◦○·▪●*—–-]\s*/, ''));
        return;
      }
      if (RE_PAGO.test(semAcento(l))) atual.pago = true;
      atual.obs += (atual.obs ? ' ' : '') + l;
    });
    fecharDia();
    return itens.filter(p => /[a-zà-ú0-9]{2}/i.test(p.titulo)).map(finalizar);
  }

  // ---------- Planilha ----------
  // abas: [{ nome, linhas: [[{v,w}]] }]
  function dePlanilha(abas, v) {
    let itens = [];
    abas.forEach(a => {
      const r = dataNoInicio(a.nome, v);
      const op = { dia: r && r.data };
      const t = lerTabela(a.linhas, v, op);
      if (t) { itens = itens.concat(t); return; }
      itens = itens.concat(lerTexto(a.linhas.map(l => {
        const cs = l.filter(c => c && limpar(c.w));
        return cs.map((c, i) => {
          if (typeof c.v !== 'number') return c.w;
          if (c.v > 40000 && c.v < 60000) return celData(c, v);
          if (c.v > 0 && c.v < 1 && i < 2) return celHora(c);
          return i ? '$' + c.v : c.w;
        }).join('  ');
      }), v, op));
    });
    return itens;
  }

  // ---------- PDF e foto: palavras com posição ----------
  // palavras: [{ x0, x1, y, h, t }] de uma página. Devolve linhas com células separadas pelos espaços largos.
  function montarLinhas(palavras) {
    const ps = palavras.filter(p => p.t.trim()).sort((a, b) => a.y - b.y || a.x0 - b.x0);
    const linhas = [];
    ps.forEach(p => {
      const l = linhas.find(x => Math.abs(x.y - p.y) < Math.max(x.h, p.h) * 0.5);
      if (l) { l.ps.push(p); l.y = (l.y * (l.ps.length - 1) + p.y) / l.ps.length; l.h = Math.max(l.h, p.h); }
      else linhas.push({ y: p.y, h: p.h, ps: [p] });
    });
    linhas.sort((a, b) => a.y - b.y);
    return linhas.map(l => {
      l.ps.sort((a, b) => a.x0 - b.x0);
      const cs = [];
      l.ps.forEach(p => {
        const u = cs[cs.length - 1];
        const vao = u ? p.x0 - u.x1 : 0;
        if (u && vao < l.h * 0.9) { u.t += (vao > l.h * 0.12 && !/\s$/.test(u.t) ? ' ' : '') + p.t; u.x1 = Math.max(u.x1, p.x1); }
        else cs.push({ x0: p.x0, x1: p.x1, t: p.t });
      });
      return Object.assign(cs.map(c => ({ x0: c.x0, x1: c.x1, t: limpar(c.t) })).filter(c => c.t), { y: l.y, h: l.h });
    }).filter(l => l.length);
  }
  function dePaginas(paginas, v, op) {
    op = op || {};
    let mapaX = null, naTabela = false;
    const alturas = op.pdf ? paginas.flat().filter(p => p.t.trim().length > 3).map(p => p.h).sort((a, b) => a - b) : [];
    const corpo = alturas[Math.floor(alturas.length / 2)] || 0;   // tamanho da letra do texto comum
    const texto = [], tabela = [];
    const ehCab = cs => cs.length >= 3 && lerCabecalho(cs.map(c => ({ w: c.t })));
    paginas.forEach(pg => {
      const ls = montarLinhas(pg);
      let usadas = new Set();
      if (!mapaX) {
        const i = ls.findIndex(ehCab);
        if (i >= 0) {
          mapaX = ls[i].map(c => ({ ...c }));
          // Título de coluna quebrado em duas linhas ("Ingresso por" / "pessoa")
          [i - 1, i + 1].forEach(j => {
            const l = ls[j];
            if (!l || Math.abs(l.y - ls[i].y) > ls[i].h * 1.7 || l.some(c => /\d/.test(c.t))) return;
            usadas.add(j);
            l.forEach(c => {
              const h = mapaX.find(x => Math.min(c.x1, x.x1) - Math.max(c.x0, x.x0) > 0);
              if (h) { h.t = j < i ? c.t + ' ' + h.t : h.t + ' ' + c.t; h.x0 = Math.min(h.x0, c.x0); h.x1 = Math.max(h.x1, c.x1); }
              else mapaX.push({ ...c });
            });
          });
          mapaX.sort((a, b) => a.x0 - b.x0);
          usadas.add(i);
          tabela.push(mapaX.map(h => ({ v: null, w: h.t })));
        }
      }
      ls.forEach((cs, n) => {
        const junto = cs.map((c, i) => (i && i >= cs.length - 3 && /^\d{1,5}[.,]\d{2}$/.test(c.t) ? '$' + c.t : c.t)).reduce((t, c, i) => t + (i ? (/^\$/.test(c) || i < 2 && !/[a-zà-ú]{3}/i.test(t) || !/[a-zà-ú]{3}/i.test(c) || cs[i].x0 - cs[i - 1].x1 < cs.h * 1.6 ? '  ' : ' – ') : '') + c, '');
        const titulo = corpo > 0 && cs.h > corpo * 1.12;
        // No texto corrido, pula a tabela de resumo (vai do cabeçalho até o próximo título ou tópico)
        if (usadas.has(n)) naTabela = true;
        else if (naTabela && op.pdf && (titulo || RE_MARCA.test(cs[0].t))) naTabela = false;
        if (!(naTabela && op.pdf)) texto.push({ t: junto, titulo });
        if (!mapaX || usadas.has(n)) return;
        const l = mapaX.map(() => null);
        cs.forEach(c => {
          // Coluna do título com maior sobreposição; sem nenhuma, a coluna que começa antes do meio da célula
          let melhor = -1, nota = 0;
          mapaX.forEach((h, i) => {
            const sob = Math.min(c.x1, h.x1) - Math.max(c.x0, h.x0);
            if (sob > nota) { nota = sob; melhor = i; }
          });
          if (melhor < 0) {
            const meio = (c.x0 + c.x1) / 2;
            melhor = 0;
            mapaX.forEach((h, i) => { if (h.x0 <= meio) melhor = i; });
          }
          l[melhor] = { v: null, w: l[melhor] ? l[melhor].w + ' ' + c.t : c.t };
        });
        tabela.push(l);
      });
    });
    if (mapaX) {
      const t = lerTabela(tabela, v, { quebrada: true });
      if (t && t.length) {
        // Tabela só de resumo e o detalhe no texto: fica com o que tem mais horários
        const x = op.pdf ? lerTexto(texto, v) : [];
        const comHora = l => l.filter(p => p.data && p.hora).length;
        return comHora(x) > comHora(t) ? x : t;
      }
    }
    return lerTexto(texto, v);
  }

  const api = { dePlanilha, dePaginas, lerTexto, lerTabela, tipoDaParada, dataNoInicio, horaNoInicio, extrairPrecos, montarLinhas };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Importador = api;
})(typeof window !== 'undefined' ? window : this);
