// QualiHUB — Cadastro (estabelecimentos, contratos, acessos)
  // ══════════════════════════════════════════════════════════════
  // CADASTRO (estabelecimentos, contratos, acessos)
  // ══════════════════════════════════════════════════════════════
  let cadSub = 'contratos';
  function renderCadastro() {
    view.innerHTML = `<div class="view-head">
      <div><div class="eyebrow">Administração</div><h1>Cadastro</h1></div>
      <div class="subtabs" id="cadSubs">
        <button data-s="contratos">Contratos</button>
        <button data-s="estabelecimentos">Estabelecimentos</button>
        <button data-s="acessos">Acessos do contrato</button>
        <button data-s="equipamentos">Equipamentos</button>
      </div></div><div id="cadBody"></div>`;
    $('#cadSubs').querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-current', String(b.dataset.s === cadSub));
      b.onclick = () => { cadSub = b.dataset.s; renderCadastro(); };
    });
    ({ contratos: cadContratos, estabelecimentos: cadEstabelecimentos, acessos: cadAcessos, equipamentos: cadEquipamentos }[cadSub])();
  }

  // Restrito ao contrato selecionado na barra superior (Etapa 1 — um
  // estabelecimento pertence a exatamente um contrato). Quem é dono do
  // contrato também vê os estabelecimentos LEGADOS (sem contrato, dos
  // tempos em que um estabelecimento não era vinculado a nenhum contrato)
  // pra poder vincular manualmente — uma vez vinculado, não muda mais.
  async function cadEstabelecimentos() {
    const cid = getContratoAtual(); const body = $('#cadBody');
    if (!cid) return body.innerHTML = `<div class="empty"><strong>Escolha um contrato</strong>Selecione um contrato acima para ver os estabelecimentos.</div>`;
    body.innerHTML = '<p class="muted">Carregando…</p>';
    let ests;
    try { ests = await DB.getEstabelecimentos({ contrato: cid }); } catch (e) { return body.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    const c = contratos.find(x => x.id === cid);
    const meEmail = (getCurrentUser().email || '').toLowerCase();
    const souDono = isMaster() || ((c && c.ownerEmail || '').toLowerCase() === meEmail);
    let legados = [];
    if (souDono) { try { legados = await DB.getEstabelecimentos({ semContrato: true }); } catch (e) {} }
    body.innerHTML = `
      ${souDono ? `<div style="margin-bottom:14px"><button class="btn primary" id="novoEst">Novo estabelecimento</button></div>` : ''}
      ${ests.length ? ests.map(e => `<div class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
          <div><strong>${esc(e.nome)}</strong>
            <div class="muted" style="font-size:.82rem">${esc(e.cnpj || '')}${e.endereco ? ' · ' + esc(e.endereco) : ''}</div>
            ${(e.lat != null && e.lng != null) ? `<div class="muted" style="font-size:.8rem;margin-top:2px">📍 ${e.lat}, ${e.lng} · <a href="https://www.google.com/maps?q=${e.lat},${e.lng}" target="_blank" rel="noopener">ver no mapa</a></div>` : ''}
          </div>
          ${souDono ? `<button class="btn sm" data-edit="${e.id}">Editar</button>` : ''}
        </div></div>`).join('')
        : `<div class="empty"><strong>Nenhum estabelecimento</strong>${souDono ? 'Cadastre o(s) estabelecimento(s) deste contrato.' : 'Este contrato ainda não tem estabelecimento cadastrado.'}</div>`}
      ${legados.length ? `<div class="eyebrow" style="margin:20px 0 8px">Estabelecimentos sem contrato (seus, legados)</div>
        ${legados.map(e => `<div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
            <strong>${esc(e.nome)}</strong>
            <button class="btn sm" data-vincular="${e.id}">Vincular a este contrato</button>
          </div></div>`).join('')}` : ''}`;
    if (!souDono) return;
    $('#novoEst').onclick = () => abrirEstModal(cid, null);
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => abrirEstModal(cid, ests.find(x => x.id === b.dataset.edit)));
    body.querySelectorAll('[data-vincular]').forEach(b => b.onclick = async () => {
      if (!confirm('Vincular este estabelecimento a este contrato? Depois de vinculado, ele não pode ser transferido para outro contrato.')) return;
      try { await DB.saveEstabelecimento({ id: b.dataset.vincular, contratoId: cid }); toast('Estabelecimento vinculado.'); cadEstabelecimentos(); }
      catch (e) { toast(e.message, true); }
    });
  }

  // Sugestão de setores típicos por classificação do contrato — só
  // preenchimento inicial no formulário (nunca grava nada sozinho no
  // servidor; o usuário ainda precisa clicar "Salvar"). Ajustável/removível
  // livremente, igual ao catálogo de planilhas do P.A.C.
  const SETORES_SUGERIDOS_POR_CLASSIFICACAO = {
    restaurante: ['Cozinha', 'Câmara fria', 'Estoque seco', 'Área de manipulação', 'Salão/Expedição', 'Vestiário', 'Área de lixo'],
    lanchonete: ['Cozinha', 'Câmara fria/Freezer', 'Estoque', 'Balcão de atendimento', 'Área de lixo'],
    padaria: ['Produção/Forno', 'Câmara fria', 'Estoque seco', 'Vitrine/Balcão', 'Vestiário', 'Área de lixo'],
    supermercado: ['Câmara fria', 'Freezer', 'Estoque seco', 'Área de manipulação', 'Frente de loja', 'Área de lixo'],
    acougue: ['Câmara fria', 'Sala de desossa', 'Estoque', 'Balcão de atendimento', 'Área de lixo'],
    salgadeira: ['Cozinha/Produção', 'Câmara fria', 'Estoque seco', 'Expedição', 'Vestiário', 'Área de lixo'],
    distribuidora: ['Câmara fria', 'Estoque seco', 'Doca de carga/descarga', 'Área administrativa'],
  };
  function abrirEstModal(cid, e) {
    const ed = !!e;
    const coord = (ed && e.lat != null && e.lng != null) ? `${e.lat}, ${e.lng}` : '';
    const classificacao = (contratos.find(c => c.id === cid) || {}).classificacao || null;
    const sugestoes = classificacao && SETORES_SUGERIDOS_POR_CLASSIFICACAO[classificacao];
    openModal(`<h2>${ed ? 'Editar' : 'Novo'} estabelecimento</h2>
      <div class="row"><label class="field"><span>Nome</span><input id="eNome" value="${ed ? esc(e.nome) : ''}"></label>
        <label class="field"><span>CNPJ</span><input id="eCnpj" value="${ed ? esc(e.cnpj || '') : ''}"></label></div>
      <label class="field"><span>Endereço</span><input id="eEnd" value="${ed ? esc(e.endereco || '') : ''}"></label>
      <label class="field"><span>Coordenadas (lat, long — padrão Google Maps)</span>
        <input id="eCoord" placeholder="-18.16572, -47.94220" value="${esc(coord)}"></label>
      <p class="muted" style="font-size:.76rem;margin-top:-6px">No Google Maps, clique com o botão direito no ponto e clique nas coordenadas para copiar; cole aqui.</p>
      <label class="field"><span>Foto do estabelecimento (opcional)</span><input type="file" id="eFoto" accept="image/*"></label>
      <div id="eFotoPrev">${ed && e.foto ? `<img src="${esc(e.foto)}" style="max-height:80px;border-radius:8px;border:1px solid var(--line)">` : ''}</div>
      <div class="field">
        <span>Setores (opcional — usado pra marcar o local de uma não conformidade)</span>
        <div id="eSetoresLista"></div>
        <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap">
          <button type="button" class="btn ghost sm" id="eSetorAdd">+ Adicionar setor</button>
          ${sugestoes ? `<button type="button" class="btn ghost sm" id="eSetorSugerir">Usar sugestões de ${esc(CLASSIFICACAO_LABEL[classificacao] || classificacao)}</button>` : ''}
        </div>
      </div>
      <div class="actions"><button class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary" id="eOk">Salvar</button></div>`);
    let foto = ed ? (e.foto || null) : null;
    $('#eFoto').onchange = async (ev) => {
      if (!ev.target.files[0]) return;
      try { foto = await _lerLogo(ev.target.files[0]); $('#eFotoPrev').innerHTML = `<img src="${esc(foto)}" style="max-height:80px;border-radius:8px;border:1px solid var(--line)">`; }
      catch (err) { toast(err.message, true); }
    };
    // Setores: cada linha guarda o id ORIGINAL (se veio de um setor já
    // existente) em data-setor-id — renomear preserva o id (ocorrências
    // antigas continuam resolvendo pro nome atual); linha nova (botão
    // "+ Adicionar" ou "sugestões") não tem id, o servidor gera o dele.
    const listaSetores = $('#eSetoresLista');
    let proximoIdxSetor = 0;
    function addLinhaSetor(nome, idOriginal) {
      const i = proximoIdxSetor++;
      listaSetores.insertAdjacentHTML('beforeend', `<div class="row" data-linha-setor="${i}" data-setor-id="${idOriginal ? esc(idOriginal) : ''}" style="margin:4px 0;align-items:center">
        <input id="eSetor_${i}" value="${esc(nome || '')}" placeholder="Ex.: Cozinha" style="flex:1">
        <button type="button" class="btn ghost sm" data-rm-setor="${i}">Remover</button>
      </div>`);
      listaSetores.querySelector(`[data-rm-setor="${i}"]`).onclick = () => listaSetores.querySelector(`[data-linha-setor="${i}"]`).remove();
    }
    (ed && e.setores || []).forEach(s => addLinhaSetor(s.nome, s.id));
    $('#eSetorAdd').onclick = () => addLinhaSetor('');
    const btnSugerir = $('#eSetorSugerir');
    if (btnSugerir) btnSugerir.onclick = () => {
      const existentes = new Set([...listaSetores.querySelectorAll('input')].map(i => i.value.trim().toLowerCase()).filter(Boolean));
      sugestoes.forEach(nome => { if (!existentes.has(nome.toLowerCase())) { addLinhaSetor(nome); existentes.add(nome.toLowerCase()); } });
    };
    $('#eOk').onclick = async () => {
      const nome = $('#eNome').value.trim(); if (!nome) return toast('Informe o nome.', true);
      let lat = null, lng = null;
      const raw = $('#eCoord').value.trim();
      if (raw) {
        const p = raw.replace(/[()]/g, '').split(',').map(s => parseFloat(s.trim()));
        if (p.length !== 2 || isNaN(p[0]) || isNaN(p[1]) || Math.abs(p[0]) > 90 || Math.abs(p[1]) > 180)
          return toast('Coordenadas inválidas. Use: -18.16572, -47.94220', true);
        lat = p[0]; lng = p[1];
      }
      const setores = [...listaSetores.querySelectorAll('[data-linha-setor]')].map(linhaEl => {
        const idx = linhaEl.dataset.linhaSetor;
        const nomeSetor = (document.getElementById(`eSetor_${idx}`)?.value || '').trim();
        if (!nomeSetor) return null;
        const obj = { nome: nomeSetor };
        if (linhaEl.dataset.setorId) obj.id = linhaEl.dataset.setorId;
        return obj;
      }).filter(Boolean);
      const payload = { nome, cnpj: $('#eCnpj').value.trim(), endereco: $('#eEnd').value.trim(), lat, lng, foto, setores };
      if (ed) payload.id = e.id; else payload.contratoId = cid;
      try { await DB.saveEstabelecimento(payload); closeModal(); toast('Estabelecimento salvo.'); cadEstabelecimentos(); }
      catch (err) { toast(err.message, true); }
    };
  }

  async function cadContratos() {
    const body = $('#cadBody'); body.innerHTML = '<p class="muted">Carregando…</p>';
    const podeEditar = (c) => isMaster() || papelNoContrato(c.id) === 'administrador';
    body.innerHTML = `<div style="margin-bottom:14px"><button class="btn primary" id="novoCtr">Novo contrato</button></div>
      ${contratos.length ? contratos.map(c => `<div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
          <div><strong>${esc(c.numero)}</strong> ${(c.regimes || []).map(k => `<span class="chip sim">${(REGIME_LABEL[k] || {}).curto || k}</span>`).join(' ')} ${c.classificacao ? `<span class="chip neutral">${esc(CLASSIFICACAO_LABEL[c.classificacao] || c.classificacao)}</span>` : ''}
            <div class="muted" style="font-size:.82rem">${esc(c.objeto || '')}${c.estabelecimentoNome ? ' · ' + esc(c.estabelecimentoNome) : ''}${c.rt && c.rt.nome ? ' · RT ' + esc(c.rt.nome) : ''}${c.vigenciaInicio ? ' · vigência ' + fmtDate(c.vigenciaInicio) + '–' + fmtDate(c.vigenciaFim) : ''}${c.periodicidadeVisita ? ' · visita ' + esc(labelPeriodicidade(c.periodicidadeVisita)) : ''}</div></div>
          <div style="display:flex;gap:8px;align-items:center;flex:none">
            ${podeEditar(c) ? `<button class="btn ghost sm" data-catalogo="${c.id}">Planilhas do P.A.C.</button><button class="btn sm" data-edit="${c.id}">Editar</button>` : ''}
          </div></div></div>`).join('')
        : `<div class="empty"><strong>Nenhum contrato</strong>Crie o primeiro contrato para começar.</div>`}`;
    $('#novoCtr').onclick = () => abrirContratoModal(null);
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => abrirContratoModal(contratos.find(x => x.id === b.dataset.edit)));
    body.querySelectorAll('[data-catalogo]').forEach(b => b.onclick = () => abrirCatalogoPacModal(b.dataset.catalogo));
  }

  // Catálogo de planilhas do P.A.C. ajustável por contrato: a derivação
  // por regime/classificação continua automática (sugestão); aqui o
  // administrador do contrato pode INCLUIR uma planilha fora da derivação
  // ou EXCLUIR uma sugerida que não se aplica à operação real — exclusão
  // de planilha obrigatória pelo regime exige justificativa (o servidor
  // valida isso; nunca silencioso). Lançamentos já feitos nunca são
  // escondidos, mesmo numa planilha excluída depois.
  async function abrirCatalogoPacModal(cid) {
    openModal(`<div class="eyebrow">Catálogo de planilhas</div><h2>Planilhas do P.A.C.</h2>
      <div id="catPacBody" class="muted">Carregando…</div>
      <div class="actions"><button class="btn" onclick="closeModal()">Fechar</button></div>`);
    let todas;
    async function load() {
      let r;
      try { r = await DB.getPlanilhasDoContrato(cid); } catch (e) { return $('#catPacBody').innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
      todas = r.planilhas;
      const origemLabel = { sugerida: 'Sugerida pelo regime', incluida: 'Incluída manualmente' };
      $('#catPacBody').innerHTML = `<p class="muted" style="font-size:.78rem">A derivação por regime/classificação é automática — aqui você ajusta o que não se aplica à operação real ou inclui algo fora dela. Excluir não apaga lançamentos já feitos.</p>
        ${todas.map(p => `<div class="card" style="box-shadow:none;border:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:10px">
          <div style="min-width:0"><strong style="font-size:.85rem">${esc(p.nome)}</strong> <span class="chip neutral">${esc(origemLabel[p.origem] || p.origem)}</span>${p.obrigatoria ? ' <span class="chip aberta">obrigatória pelo regime</span>' : ''}
            <div class="muted" style="font-size:.76rem">${p.total || 0} lançamento(s)</div></div>
          <button type="button" class="btn danger sm" data-excluir="${p.id}">Excluir</button>
        </div>`).join('')}
        <div class="field" style="margin-top:12px"><span>Incluir outra planilha do catálogo</span>
          <select id="catPacIncluirSel"><option value="">— escolha —</option>
            ${(await DB.getPlanilhaTipos()).filter(t => !todas.some(p => p.id === t.id)).map(t => `<option value="${t.id}">${esc(t.nome)}</option>`).join('')}
          </select>
          <button type="button" class="btn ghost sm" id="catPacIncluirBtn" style="margin-top:6px">Incluir</button>
        </div>`;
      $('#catPacBody').querySelectorAll('[data-excluir]').forEach(b => b.onclick = async () => {
        const p = todas.find(x => x.id === b.dataset.excluir);
        if (!confirm(`Excluir "${p.nome}" do catálogo deste contrato? O histórico de lançamentos é preservado — só deixa de ser exigido daqui pra frente.`)) return;
        let justificativa = null;
        if (p.obrigatoria) {
          justificativa = prompt(`"${p.nome}" é obrigatória pelo regime deste contrato. Informe uma justificativa para excluir:`);
          if (!justificativa || !justificativa.trim()) return toast('Justificativa obrigatória para excluir uma planilha exigida pelo regime.', true);
        }
        try { await DB.configurarCatalogoPac(cid, { excluir: [{ id: p.id, justificativa }] }); toast('Planilha excluída do catálogo deste contrato.'); load(); }
        catch (e) { toast(e.message, true); }
      });
      const incluirBtn = $('#catPacIncluirBtn');
      if (incluirBtn) incluirBtn.onclick = async () => {
        const id = $('#catPacIncluirSel').value; if (!id) return;
        try { await DB.configurarCatalogoPac(cid, { incluir: [id] }); toast('Planilha incluída.'); load(); }
        catch (e) { toast(e.message, true); }
      };
    }
    load();
  }

  function abrirContratoModal(c) {
    const ed = !!c;
    // Estabelecimento não faz mais parte do formulário de contrato (Etapa 1
    // — um contrato tem 1+ estabelecimentos, geridos em Cadastro →
    // Estabelecimentos). Na criação, aceita opcionalmente o primeiro
    // estabelecimento; na edição, só mostra a lista (somente leitura).
    const estabRO = (ed && c.estabelecimentos && c.estabelecimentos.length)
      ? `<div class="field"><span style="display:block;font-size:.8rem;font-weight:600;margin-bottom:6px">Estabelecimentos deste contrato</span>
          <div class="muted" style="font-size:.85rem">${c.estabelecimentos.map(e => esc(e.nome)).join(', ')}</div>
          <p class="muted" style="font-size:.74rem;margin:4px 0 0">Editar/adicionar em Cadastro → Estabelecimentos.</p></div>`
      : '';
    openModal(`<h2>${ed ? 'Editar' : 'Novo'} contrato</h2>
      <label class="field"><span>Número</span><input id="cNum" value="${ed ? esc(c.numero) : ''}"></label>
      ${!ed ? `<div class="row"><label class="field"><span>Primeiro estabelecimento (opcional)</span><input id="cEstNome" placeholder="Nome"></label>
        <label class="field"><span>CNPJ (opcional)</span><input id="cEstCnpj"></label></div>` : estabRO}
      <label class="field"><span>Objeto do contrato</span><input id="cObj" value="${ed ? esc(c.objeto || '') : ''}"></label>
      <label class="field"><span>Classificação (tipo de estabelecimento)</span>
        <select id="cClass"><option value="">— selecione —</option>
          ${CLASSIFICACOES.map(cl => `<option value="${cl.key}" ${ed && c.classificacao === cl.key ? 'selected' : ''}>${cl.label}</option>`).join('')}
        </select></label>
      <div class="row"><label class="field"><span>Responsável Técnico (nome)</span><input id="cRtNome" value="${ed && c.rt ? esc(c.rt.nome || '') : ''}" placeholder="Ex.: Dra. Fulana de Tal"></label>
        <label class="field"><span>Conselho (CRMV/CRQ)</span><input id="cRtConselho" value="${ed && c.rt ? esc(c.rt.conselho || '') : ''}" placeholder="Ex.: CRMV-GO 1234"></label></div>
      <div class="row"><label class="field"><span>Vigência — início</span><input type="date" id="cIni" value="${ed ? (c.vigenciaInicio || '') : ''}"></label>
        <label class="field"><span>Vigência — fim</span><input type="date" id="cFim" value="${ed ? (c.vigenciaFim || '') : ''}"></label></div>
      <div class="field"><span style="display:block;font-size:.8rem;font-weight:600;margin-bottom:6px">Regimes de inspeção (marque todos que se aplicam)</span>
        <div style="display:flex;flex-direction:column;gap:7px">
          ${REGIMES.map(rg => `<label style="display:flex;gap:8px;align-items:center;font-weight:400;margin:0"><input type="checkbox" class="cReg" value="${rg.key}" style="width:auto" ${ed && (c.regimes || []).includes(rg.key) ? 'checked' : ''}>${rg.label}</label>`).join('')}
        </div>
        <span class="muted" style="font-size:.75rem;display:block;margin-top:6px">O conjunto de planilhas do P.A.C. é definido por esses regimes.</span></div>
      <div class="row">
        <label class="field"><span>Periodicidade da visita técnica</span>
          <select id="cPeriodTipo"><option value="">— não definida —</option>
            ${PERIODICIDADES_VISITA.map(p => `<option value="${p.key}" ${ed && c.periodicidadeVisita?.tipo === p.key ? 'selected' : ''}>${p.label}</option>`).join('')}
          </select></label>
        <label class="field" id="cPeriodVezesWrap" style="display:${ed && c.periodicidadeVisita?.tipo === 'personalizada' ? 'block' : 'none'}">
          <span>Vezes por semana</span><input id="cPeriodVezes" type="number" step="1" min="1" value="${ed && c.periodicidadeVisita?.vezesPorSemana ? c.periodicidadeVisita.vezesPorSemana : ''}"></label>
      </div>
      <span class="muted" style="font-size:.75rem;display:block;margin-top:-6px">Alimenta o alerta de agenda no módulo Visitas.</span>
      <div class="actions"><button class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary" id="cOk">Salvar</button></div>`);
    $('#cPeriodTipo').onchange = () => { $('#cPeriodVezesWrap').style.display = $('#cPeriodTipo').value === 'personalizada' ? 'block' : 'none'; };
    $('#cOk').onclick = async () => {
      const numero = $('#cNum').value.trim(); if (!numero) return toast('Informe o número.', true);
      try {
        const periodTipo = $('#cPeriodTipo').value;
        if (periodTipo === 'personalizada' && !$('#cPeriodVezes').value) return toast('Informe quantas vezes por semana.', true);
        const payload = { numero, objeto: $('#cObj').value.trim(),
          vigenciaInicio: $('#cIni').value || null, vigenciaFim: $('#cFim').value || null,
          classificacao: $('#cClass').value || null,
          rt: { nome: $('#cRtNome').value.trim(), conselho: $('#cRtConselho').value.trim() },
          regimes: [...document.querySelectorAll('.cReg:checked')].map(x => x.value),
          periodicidadeVisita: periodTipo ? { tipo: periodTipo, vezesPorSemana: periodTipo === 'personalizada' ? Number($('#cPeriodVezes').value) : undefined } : null };
        if (ed) payload.id = c.id;
        let estabelecimentoInicial;
        if (!ed) {
          const nomeEst = $('#cEstNome').value.trim();
          if (nomeEst) estabelecimentoInicial = { nome: nomeEst, cnpj: $('#cEstCnpj').value.trim() };
        }
        await DB.saveContrato(payload, estabelecimentoInicial);
        closeModal(); toast('Contrato salvo.'); await refreshMe(); await carregarContratos(); cadContratos();
      } catch (e) { toast(e.message, true); }
    };
  }

  async function cadAcessos() {
    const cid = getContratoAtual(); const body = $('#cadBody');
    if (!cid) return body.innerHTML = `<div class="empty"><strong>Escolha um contrato</strong>Selecione o contrato para gerenciar seus acessos.</div>`;
    if (papelNoContrato(cid) !== 'administrador') return body.innerHTML = `<div class="empty"><strong>Acesso restrito</strong>Só o administrador deste contrato gerencia os acessos.</div>`;
    body.innerHTML = '<p class="muted">Carregando…</p>';
    let acessos = [];
    try { acessos = await DB.getAcessos(cid); } catch (e) { return body.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    const papeis = Object.keys(PAPEIS);
    body.innerHTML = `<div class="card">
      <div class="eyebrow">Adicionar acesso</div>
      <div class="row" style="margin-top:8px">
        <input id="aEmail" placeholder="e-mail@dominio.com" style="flex:2 1 220px">
        <input id="aNome" placeholder="Nome (opcional)">
        <select id="aPapel">${papeis.map(p => `<option value="${p}">${PAPEIS[p].label}</option>`).join('')}</select>
        <button class="btn primary" id="aAdd" style="flex:0 0 auto">Adicionar</button>
      </div></div>
      <div style="margin-top:14px">${acessos.length ? acessos.map(a => `<div class="card" style="display:flex;justify-content:space-between;align-items:center">
        <div><strong>${esc(a.name || a.email)}</strong>
          <div class="muted" style="font-size:.82rem">${esc(a.email)} · ${esc((PAPEIS[a.papel]||{}).label || a.papel)}</div></div>
        <button class="btn sm danger" data-rm="${a.id}">Remover</button></div>`).join('')
        : `<div class="empty"><strong>Nenhum acesso ainda</strong>Adicione o fiscal, o gestor e os executores deste contrato.</div>`}</div>`;
    $('#aAdd').onclick = async () => {
      const email = $('#aEmail').value.trim(); if (!email.includes('@')) return toast('E-mail inválido.', true);
      if (acessos.some(a => (a.email || '').toLowerCase() === email.toLowerCase()))
        return toast('Este e-mail já está atribuído a este contrato.', true);
      try { await DB.addAcesso(cid, { email, papel: $('#aPapel').value, name: $('#aNome').value.trim() });
        toast('Acesso adicionado.'); membrosCache = {}; cadAcessos(); } catch (e) { toast(e.message, true); }
    };
    body.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
      try { await DB.removeAcesso(b.dataset.rm, cid); toast('Acesso removido.'); membrosCache = {}; cadAcessos(); }
      catch (e) { toast(e.message, true); }
    });
  }

  // ── Equipamentos / recintos (controle de temperatura) ──────────
  async function cadEquipamentos() {
    const cid = getContratoAtual(); const body = $('#cadBody');
    if (!cid) return body.innerHTML = `<div class="empty"><strong>Escolha um contrato</strong>Selecione o contrato para cadastrar seus equipamentos.</div>`;
    if (papelNoContrato(cid) !== 'administrador') return body.innerHTML = `<div class="empty"><strong>Acesso restrito</strong>Só o administrador deste contrato cadastra equipamentos.</div>`;
    body.innerHTML = '<p class="muted">Carregando…</p>';
    let eqs;
    try { eqs = await DB.getEquipamentos(cid); } catch (e) { return body.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    body.innerHTML = `<p class="muted" style="font-size:.85rem;margin:0 0 12px">Câmaras, balcões e recintos com seus limites de temperatura e frequência. Definem a conformidade automática e recebem o sensor IoT.</p>
      <div style="margin-bottom:14px"><button class="btn primary" id="novoEq">Novo equipamento</button></div>
      ${eqs.length ? eqs.map(e => cardEquip(e, cid)).join('') : `<div class="empty"><strong>Nenhum equipamento</strong>Cadastre a primeira câmara/balcão/sala para o controle de temperatura.</div>`}`;
    $('#novoEq').onclick = () => abrirEquipModal(cid, null);
    body.querySelectorAll('[data-edit-eq]').forEach(b => b.onclick = () => abrirEquipModal(cid, eqs.find(x => x.id === b.dataset.editEq)));
    body.querySelectorAll('[data-del-eq]').forEach(b => b.onclick = async () => {
      if (!confirm('Excluir este equipamento? O histórico de medições é preservado (não é possível recuperar o cadastro depois).')) return;
      try { await DB.removeEquipamento(b.dataset.delEq); toast('Equipamento excluído — histórico preservado.'); cadEquipamentos(); } catch (e) { toast(e.message, true); }
    });
    // Desativar: converte pra modo manual preservando as credenciais Tuya
    // e todo o histórico — útil pra manutenção do sensor sem perder o
    // equipamento. Reativar EXIGE testar a conexão de novo (nunca
    // automático só porque a Tuya voltou a responder).
    body.querySelectorAll('[data-desativar-sensor]').forEach(b => b.onclick = async () => {
      if (!confirm('Isso desativa o sensor e converte o equipamento pra modo manual, preservando todo o histórico. Continuar?')) return;
      try { await DB.desativarSensor(b.dataset.desativarSensor); toast('Sensor desativado — equipamento em modo manual.'); cadEquipamentos(); } catch (e) { toast(e.message, true); }
    });
    body.querySelectorAll('[data-reativar-sensor]').forEach(b => b.onclick = async () => {
      try { await DB.reativarSensor(b.dataset.reativarSensor); toast('Sensor reativado.'); cadEquipamentos(); } catch (e) { toast(e.message, true); }
    });
    body.querySelectorAll('[data-tok]').forEach(b => b.onclick = () => {
      const el = document.getElementById('tok_' + b.dataset.tok); if (el) { el.style.display = el.style.display === 'none' ? 'block' : 'none'; }
    });
    body.querySelectorAll('[data-copia]').forEach(b => b.onclick = () => { navigator.clipboard?.writeText(b.dataset.copia); toast('Copiado.'); });
    body.querySelectorAll('[data-regen]').forEach(b => b.onclick = async () => {
      if (!confirm('Regerar o token? O sensor precisará ser reconfigurado com o novo token.')) return;
      try { await DB.regenerarTokenEquip(b.dataset.regen); toast('Token regerado.'); cadEquipamentos(); } catch (e) { toast(e.message, true); }
    });
    // "Sincronizar agora": consulta a Tuya na hora, fora do ciclo
    // automático de 15min — reaproveita a mesma dedup por property.time do
    // poller, então clicar várias vezes não duplica nada no P.A.C.
    body.querySelectorAll('[data-sync]').forEach(b => b.onclick = async () => {
      const msgEl = document.getElementById('sync-msg-' + b.dataset.sync);
      b.disabled = true; if (msgEl) msgEl.textContent = 'Consultando…';
      try {
        const r = await DB.sincronizarTuyaAgora(b.dataset.sync);
        if (msgEl) msgEl.textContent = r.novo ? `Leitura nova: ${r.valor}°C` : 'Sensor sem leitura nova desde a última consulta.';
        toast(r.novo ? 'Sincronizado — leitura nova registrada.' : 'Sincronizado — sem leitura nova do sensor.');
        cadEquipamentos();
      } catch (e) {
        if (msgEl) msgEl.textContent = '';
        toast(e.message, true);
        b.disabled = false;
      }
    });
  }

  function cardEquip(e, cid) {
    const faixa = (e.limiteMin != null || e.limiteMax != null) ? `${e.limiteMin ?? '-∞'}°C a ${e.limiteMax ?? '+∞'}°C` : 'sem limite definido';
    const modoLbl = { manual: 'Manual', iot: 'IoT' }[e.modo] || e.modo;
    const temIot = e.modo === 'iot';
    const multiEst = cid && estabelecimentosDoContrato(cid).length > 1;
    const avisoPendente = e.modoPendenteRevisao ? `<div class="chip aberta" style="margin-top:6px">Modo "Manual + IoT" migrado automaticamente — revise e confirme o modo (salve o cadastro de novo)</div>` : '';
    const avisoDesativado = (e.modoAnterior === 'iot' && e.sensorAtivo === false) ? `<div class="chip neutral" style="margin-top:6px">Sensor IoT desativado por manutenção — equipamento em modo manual</div>` : '';
    return `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <div><strong>${esc(e.nome)}</strong> <span class="chip neutral">${esc((CATEGORIAS_EQUIP[e.categoria] || e.categoria))}</span>
          <div class="muted" style="font-size:.82rem;margin-top:2px">${multiEst ? esc(nomeEstabelecimento(cid, e.estabelecimentoId) || 'Sem estabelecimento') + ' · ' : ''}Faixa: ${faixa}${e.freqPorDia ? ' · ' + e.freqPorDia + '×/dia' : ''} · ${modoLbl}</div>
          ${avisoPendente}${avisoDesativado}</div>
        <div style="display:flex;gap:6px;flex:none;flex-wrap:wrap">
          <button class="btn sm" data-edit-eq="${e.id}">Editar</button>
          ${temIot ? `<button class="btn ghost sm" data-desativar-sensor="${e.id}">Desativar sensor</button>` : ''}
          ${(e.modoAnterior === 'iot' && e.sensorAtivo === false) ? `<button class="btn ghost sm" data-reativar-sensor="${e.id}">Reativar sensor</button>` : ''}
          <button class="btn sm danger" data-del-eq="${e.id}">Excluir</button>
        </div>
      </div>
      ${temIot && e.token ? `<div style="margin-top:10px">
        <button class="btn ghost sm" data-tok="${e.id}">Mostrar/ocultar dados do sensor (IoT)</button>
        <div id="tok_${e.id}" style="display:none;margin-top:8px;background:var(--surface-2);border-radius:8px;padding:10px;font-size:.8rem">
          <div><b>Endpoint:</b> <span class="mono">${esc(IOT_ENDPOINT)}</span> <button class="btn ghost sm" data-copia="${esc(IOT_ENDPOINT)}">copiar</button></div>
          <div style="margin-top:4px"><b>Token:</b> <span class="mono" style="word-break:break-all">${esc(e.token)}</span> <button class="btn ghost sm" data-copia="${esc(e.token)}">copiar</button></div>
          <div class="muted" style="margin-top:6px">O sensor faz <b>POST</b> em JSON: <span class="mono">{ "token": "…", "valor": 4.2 }</span>. Opcional: <span class="mono">"medidoEm"</span> (epoch ms).</div>
          <button class="btn sm" data-regen="${e.id}" style="margin-top:8px">Regerar token</button>
          ${e.tuyaDeviceId ? `<div class="muted" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">
            <b>Sensor Tuya:</b> ${e.tuyaUltimaLeituraEm ? `última leitura ${new Date(e.tuyaUltimaLeituraEm).toLocaleString('pt-BR')}` : 'ainda sem leitura'}
            ${e.tuyaUltimoErro ? `<br><span class="chip atraso">Erro em ${new Date(e.tuyaUltimoErro.em).toLocaleString('pt-BR')}: ${esc(e.tuyaUltimoErro.msg)}</span>` : ''}
            <div style="margin-top:6px"><button class="btn ghost sm" data-sync="${e.id}">Sincronizar agora</button>
              <span class="muted" id="sync-msg-${e.id}" style="margin-left:6px"></span></div>
          </div>` : ''}
        </div></div>` : ''}
    </div>`;
  }

  function abrirEquipModal(cid, e) {
    const ed = !!e;
    const cats = Object.entries(CATEGORIAS_EQUIP).map(([k, v]) => `<option value="${k}" ${ed && e.categoria === k ? 'selected' : ''}>${v}</option>`).join('');
    const modos = [['manual', 'Manual'], ['iot', 'IoT (sensor)']].map(([k, v]) => `<option value="${k}" ${ed && e.modo === k ? 'selected' : ''}>${v}</option>`).join('');
    const modoAtual = ed ? e.modo : 'manual';
    const avisoPendenteModal = (ed && e.modoPendenteRevisao) ? `<p class="chip aberta" style="display:inline-block;margin:0 0 10px">Modo "Manual + IoT" (removido) migrado automaticamente — escolha Manual ou IoT e salve pra confirmar.</p>` : '';
    const regioes = [['us', 'América'], ['eu', 'Europa'], ['cn', 'China'], ['in', 'Índia']]
      .map(([k, v]) => `<option value="${k}" ${ed && (e.tuyaRegiao || 'us') === k ? 'selected' : ''}>${v}</option>`).join('');
    openModal(`<h2>${ed ? 'Editar' : 'Novo'} equipamento / recinto</h2>
      ${avisoPendenteModal}
      <div class="row"><label class="field"><span>Nome</span><input id="eqNome" value="${ed ? esc(e.nome) : ''}" placeholder="Ex.: Câmara fria 1"></label>
        <label class="field"><span>Categoria</span><select id="eqCat">${cats}</select></label></div>
      <div class="row"><label class="field"><span>Limite mínimo (°C)</span><input id="eqMin" type="number" step="any" value="${ed && e.limiteMin != null ? e.limiteMin : ''}"></label>
        <label class="field"><span>Limite máximo (°C)</span><input id="eqMax" type="number" step="any" value="${ed && e.limiteMax != null ? e.limiteMax : ''}"></label></div>
      <div class="row"><label class="field"><span>Frequência (medições por dia)</span><input id="eqFreq" type="number" step="1" min="1" max="24" value="${ed && e.freqPorDia != null ? e.freqPorDia : ''}" placeholder="Ex.: 3"></label>
        <label class="field"><span>Forma de medição</span><select id="eqModo">${modos}</select></label></div>
      <div class="field">
        <span>Horários de medição (janelas programadas) — opcional</span>
        <p class="muted" style="font-size:.76rem;margin:0 0 6px">Sem horários, toda leitura válida cria um registro (comportamento atual). Com horários, só a leitura mais próxima de cada horário previsto conta como regular — o resto fica telemetria/extraordinária.</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
          <button type="button" class="btn ghost sm" id="eqHorAuto">Distribuição automática</button>
          <button type="button" class="btn ghost sm" id="eqHorCustom">Horários personalizados</button>
          <button type="button" class="btn ghost sm" id="eqHorLimpar">Sem programação</button>
        </div>
        <div id="eqHorAutoBlock" style="display:none"><label class="field" style="margin:0;max-width:200px"><span>Primeiro horário</span><input type="time" id="eqHorPrimeiro"></label></div>
        <div id="eqHorCustomBlock" style="display:none"></div>
        <div id="eqHorPreview" class="muted" style="font-size:.82rem;margin-top:6px"></div>
      </div>
      <label class="field"><span>Identificação do sensor (opcional)</span><input id="eqSensor" value="${ed ? esc(e.sensorId || '') : ''}" placeholder="Ex.: ESP32-cam1"></label>
      ${campoEstabelecimento(cid, ed ? (e.estabelecimentoId || null) : null, 'eqEst')}
      <p class="muted" style="font-size:.76rem;margin-top:-4px">Em modo IoT, um token é gerado ao salvar (aparece no card do equipamento).</p>
      <div id="eqTuyaBlock" style="display:${modoAtual === 'iot' ? 'block' : 'none'};margin-top:10px;background:var(--surface-2);border-radius:8px;padding:10px">
        <p class="eyebrow" style="margin:0 0 8px">Sensor Tuya (opcional)</p>
        <label class="field"><span>Device ID</span>
          <select id="eqTuyaDeviceSelect"><option value="">Carregando dispositivos da empresa…</option></select>
        </label>
        <div id="eqTuyaDeviceManualWrap" style="display:none;margin-top:4px">
          <label class="field"><span>Device ID (digitado manualmente)</span><input id="eqTuyaDeviceId" value="${ed ? esc(e.tuyaDeviceId || '') : ''}"></label>
        </div>
        <button type="button" class="btn ghost sm" id="eqTuyaDeviceManualToggle" style="margin-top:4px;display:none">Digitar o Device ID manualmente</button>
        <details id="eqTuyaEscapeHatch" style="margin-top:10px" ${ed && e.tuyaAccessId ? 'open' : ''}>
          <summary style="cursor:pointer">Usar outra credencial Tuya para este sensor</summary>
          <p class="muted" style="font-size:.76rem;margin:6px 0">Só preencha se este sensor pertencer a uma conta/projeto Tuya DIFERENTE do resto da empresa — a maioria dos sensores nunca precisa disto (a credencial já é a da empresa, cadastrada em "Minha Empresa").</p>
          <div class="row"><label class="field"><span>Access ID</span><input id="eqTuyaAccessId" value="${ed ? esc(e.tuyaAccessId || '') : ''}"></label>
            <label class="field"><span>Access Secret${ed && e.tuyaAccessId ? ' (deixe em branco pra manter o atual)' : ''}</span><input type="password" id="eqTuyaAccessSecret" placeholder="${ed && e.tuyaAccessId ? '••••••••' : ''}" autocomplete="new-password"></label></div>
          <label class="field" style="max-width:220px"><span>Região</span><select id="eqTuyaRegiao">${regioes}</select></label>
        </details>
        <button class="btn ghost sm" type="button" id="eqTuyaTestar" style="margin-top:8px">Testar conexão</button><div id="eqTuyaResultado" style="margin-top:8px"></div>
        <div class="row" style="margin-top:8px"><label class="field"><span>Data point (código)</span><input id="eqTuyaDpCode" value="${ed ? esc(e.tuyaDpCode || '') : ''}" placeholder="Ex.: temp_current_external"></label>
          <label class="field"><span>Escala (divisor)</span><input id="eqTuyaEscala" type="number" step="any" value="${ed && e.tuyaEscala != null ? e.tuyaEscala : 10}"></label></div>
        <p class="muted" style="font-size:.74rem;margin-top:6px">O sensor é consultado a cada 15 min (padrão do sistema) — um registro novo só é criado quando o sensor realmente reportar uma medição nova, nunca a cada consulta. "Frequência (medições por dia)" acima é só informativa, não afeta o sensor Tuya.</p>
      </div>
      <div class="actions"><button class="btn" onclick="closeModal()">Cancelar</button><button class="btn primary" id="eqOk">Salvar</button></div>`);
    // Device ID: por padrão um seletor buscado na credencial da empresa/
    // sistema do contrato (GET .../tuya/dispositivos) — o admin não digita
    // mais Access ID/Secret pra cada sensor. Sem integração configurada
    // (ou a Tuya fora do ar agora), cai pro campo manual sozinho, sem
    // travar o cadastro por causa disso.
    const deviceIdAtual = ed ? (e.tuyaDeviceId || '') : '';
    function mostrarDeviceManual() {
      $('#eqTuyaDeviceManualWrap').style.display = 'block';
      $('#eqTuyaDeviceManualToggle').style.display = 'none';
    }
    $('#eqTuyaDeviceManualToggle').onclick = mostrarDeviceManual;
    function lerTuyaDeviceId() {
      return $('#eqTuyaDeviceManualWrap').style.display !== 'none' ? $('#eqTuyaDeviceId').value.trim() : ($('#eqTuyaDeviceSelect').value || '');
    }
    let dispositivosCarregados = false;
    async function carregarDispositivosTuya() {
      const sel = $('#eqTuyaDeviceSelect');
      try {
        const r = await DB.getDispositivosTuyaDoContrato(cid);
        const disps = r.dispositivos || [];
        if (!disps.length) throw new Error('sem dispositivos');
        sel.innerHTML = '<option value="">— selecione —</option>' + disps.map((d) => {
          const bloqueado = d.emUso && d.deviceId !== deviceIdAtual;
          const label = `${d.nome || d.deviceId} (${d.deviceId})${d.online ? '' : ' · offline'}${bloqueado ? ' · já em uso por outro equipamento' : ''}`;
          return `<option value="${esc(d.deviceId)}" ${d.deviceId === deviceIdAtual ? 'selected' : ''} ${bloqueado ? 'disabled' : ''}>${esc(label)}</option>`;
        }).join('');
        $('#eqTuyaDeviceManualToggle').style.display = 'inline-block';
        if (deviceIdAtual && !disps.some(d => d.deviceId === deviceIdAtual)) mostrarDeviceManual();
      } catch (err) {
        sel.closest('.field').style.display = 'none';
        mostrarDeviceManual();
      }
    }
    $('#eqModo').onchange = () => {
      const m = $('#eqModo').value;
      $('#eqTuyaBlock').style.display = m === 'iot' ? 'block' : 'none';
      if (m === 'iot' && !dispositivosCarregados) { dispositivosCarregados = true; carregarDispositivosTuya(); }
    };
    if (modoAtual === 'iot') { dispositivosCarregados = true; carregarDispositivosTuya(); }

    // Horários de medição (janelas programadas) — replica em JS a MESMA
    // distribuição automática do backend (temperature-schedule.js) só pra
    // pré-visualizar antes de salvar; quem valida/persiste de verdade é
    // sempre o servidor. `horarioModo` é só estado da UI (não é enviado);
    // o que vai no payload é sempre o array final (ou null).
    let horarioModo = (ed && e.horarios?.length) ? 'custom' : 'nenhum';
    let horariosAtuais = (ed && e.horarios) ? [...e.horarios] : null;
    function _distribuirPreview(x, primeiro) {
      const n = Number(x);
      if (!Number.isInteger(n) || n <= 0) return [];
      const [hh, mm] = (primeiro || '00:00').split(':').map(Number);
      const inicio = hh * 60 + mm, passo = 1440 / n, out = [];
      for (let i = 0; i < n; i++) { const min = Math.round((inicio + i * passo) % 1440); out.push(String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0')); }
      return out;
    }
    function _renderHorarioCustomLista() {
      const n = Number($('#eqFreq').value) || 0;
      const atuais = Array.isArray(horariosAtuais) ? horariosAtuais : [];
      $('#eqHorCustomBlock').innerHTML = n > 0
        ? Array.from({ length: n }, (_, i) => `<label class="field" style="margin:4px 0;max-width:200px"><span>Horário ${i + 1}</span><input type="time" class="eqHorCustomInput" data-i="${i}" value="${esc(atuais[i] || '')}"></label>`).join('')
        : '<p class="muted" style="font-size:.78rem">Informe a frequência (medições por dia) primeiro.</p>';
      $('#eqHorCustomBlock').querySelectorAll('.eqHorCustomInput').forEach(inp => inp.oninput = () => {
        const vals = [...$('#eqHorCustomBlock').querySelectorAll('.eqHorCustomInput')].map(i2 => i2.value);
        horariosAtuais = vals.every(v => v) ? vals : null;
        _renderHorarioPreview();
      });
    }
    function _renderHorarioPreview() {
      $('#eqHorPreview').textContent = (horarioModo !== 'nenhum' && horariosAtuais?.length)
        ? 'Horários: ' + [...horariosAtuais].sort().join(', ')
        : (horarioModo === 'nenhum' ? 'Sem programação de horários — toda leitura cria um registro (comportamento atual).' : 'Preencha todos os horários.');
    }
    function _aplicarModoHorario() {
      $('#eqHorAutoBlock').style.display = horarioModo === 'auto' ? 'block' : 'none';
      $('#eqHorCustomBlock').style.display = horarioModo === 'custom' ? 'block' : 'none';
      if (horarioModo === 'custom') _renderHorarioCustomLista();
      _renderHorarioPreview();
    }
    $('#eqHorAuto').onclick = () => { horarioModo = 'auto'; if (!$('#eqHorPrimeiro').value) $('#eqHorPrimeiro').value = '06:00'; horariosAtuais = _distribuirPreview($('#eqFreq').value, $('#eqHorPrimeiro').value); _aplicarModoHorario(); };
    $('#eqHorCustom').onclick = () => { horarioModo = 'custom'; _aplicarModoHorario(); };
    $('#eqHorLimpar').onclick = () => { horarioModo = 'nenhum'; horariosAtuais = null; _aplicarModoHorario(); };
    $('#eqHorPrimeiro').oninput = () => { horariosAtuais = _distribuirPreview($('#eqFreq').value, $('#eqHorPrimeiro').value); _renderHorarioPreview(); };
    $('#eqFreq').addEventListener('input', () => {
      if (horarioModo === 'auto') horariosAtuais = _distribuirPreview($('#eqFreq').value, $('#eqHorPrimeiro').value || '06:00');
      if (horarioModo === 'custom') _renderHorarioCustomLista();
      _renderHorarioPreview();
    });
    _aplicarModoHorario();
    // Telemetria auxiliar (ambiente/umidade/bateria): detectada junto da
    // sonda em "Testar conexão" e ecoada no salvar como campo oculto —
    // mesmo padrão já usado pra tuyaDpCode/tuyaEscala. Preserva o que já
    // estava salvo até um novo teste confirmar/atualizar.
    let auxDetectado = { tuyaAmbiente: (ed && e.tuyaAmbiente) || null, tuyaUmidade: (ed && e.tuyaUmidade) || null, tuyaBateria: (ed && e.tuyaBateria) || null };
    $('#eqTuyaTestar').onclick = async () => {
      $('#eqTuyaTestar').disabled = true;
      $('#eqTuyaResultado').innerHTML = '<p class="muted" style="font-size:.78rem">Testando…</p>';
      try {
        const credenciais = {
          tuyaAccessId: $('#eqTuyaAccessId').value.trim(),
          tuyaAccessSecret: $('#eqTuyaAccessSecret').value,
          tuyaDeviceId: lerTuyaDeviceId(),
          tuyaRegiao: $('#eqTuyaRegiao').value,
        };
        if (!credenciais.tuyaDeviceId) { $('#eqTuyaTestar').disabled = false; return toast('Escolha o Device ID primeiro.', true); }
        // Equipamento já existe → testa no seu próprio id (credencial
        // própria se o escape hatch estiver preenchido; senão a da
        // empresa/sistema, já salva). Equipamento NOVO (ainda sem id) →
        // testa pelo contrato, com o mesmo fallback, sem precisar salvar
        // um rascunho só pra poder testar o sensor.
        const r = ed ? await DB.testarTuya(e.id, credenciais) : await DB.testarTuyaContrato(cid, credenciais);
        const temps = r.temperaturas || [];
        auxDetectado = {
          tuyaAmbiente: r.ambiente ? { code: r.ambiente.code, scale: r.ambiente.scale, unit: r.ambiente.unit } : null,
          tuyaUmidade: r.umidade ? { code: r.umidade.code, scale: r.umidade.scale } : null,
          tuyaBateria: r.bateria ? { code: r.bateria.code } : null,
        };
        const auxLinhas = [
          r.ambiente ? `Temperatura ambiente: ${r.ambiente.valorAtual}${esc(r.ambiente.unit || '')}` : null,
          r.umidade ? `Umidade ambiente: ${r.umidade.valorAtual}%` : null,
          r.bateria ? `Tensão da bateria: ${esc(r.bateria.label || r.bateria.estado || '—')}` : null,
        ].filter(Boolean).join(' · ');
        if (!temps.length) {
          $('#eqTuyaResultado').innerHTML = '<p class="muted" style="font-size:.78rem">O sensor respondeu, mas não encontrei nenhuma temperatura nele.</p>';
        } else {
          // Nomenclatura: a sonda externa é o ponto de medição controlado
          // (ex.: dentro da câmara fria); o sensor interno do próprio
          // módulo mede a temperatura do AMBIENTE onde o módulo está.
          const rotulo = (t) => t.code === 'temp_current_external' ? 'Temperatura sonda (°C)' : (t.code === 'temp_current' ? 'Temperatura ambiente (°C)' : t.code);
          $('#eqTuyaResultado').innerHTML = `<p class="muted" style="font-size:.78rem">Escolha qual temperatura este equipamento deve acompanhar:</p>
             <select id="eqTuyaDpEscolha">${temps.map(t => `<option value="${esc(t.code)}" data-escala="${t.escalaSugerida}">${esc(rotulo(t))} — ${t.valorCalibrado}${esc(t.unidade)} agora</option>`).join('')}</select>
             ${auxLinhas ? `<p class="muted" style="font-size:.76rem;margin-top:6px">Telemetria detectada: ${auxLinhas}</p>` : ''}`;
          const aplicarEscolha = () => {
            const op = $('#eqTuyaDpEscolha').selectedOptions[0];
            $('#eqTuyaDpCode').value = op.value;
            $('#eqTuyaEscala').value = op.dataset.escala;
          };
          $('#eqTuyaDpEscolha').onchange = aplicarEscolha;
          // Pré-seleciona a sonda externa quando existir (senão, a primeira
          // da lista) — escala já vem preenchida sozinha, sem precisar digitar.
          const idxExterna = temps.findIndex(t => t.code === 'temp_current_external');
          $('#eqTuyaDpEscolha').selectedIndex = idxExterna >= 0 ? idxExterna : 0;
          aplicarEscolha();
        }
      } catch (err) {
        $('#eqTuyaResultado').innerHTML = `<p class="chip atraso" style="display:inline-block">${esc(err.message)}</p>`;
      }
      $('#eqTuyaTestar').disabled = false;
    };
    $('#eqOk').onclick = async () => {
      const nome = $('#eqNome').value.trim(); if (!nome) return toast('Informe o nome.', true);
      if (horarioModo !== 'nenhum' && (!horariosAtuais || horariosAtuais.length !== Number($('#eqFreq').value))) {
        return toast('Preencha todos os horários (a quantidade precisa casar com a frequência).', true);
      }
      const payload = { nome, categoria: $('#eqCat').value, limiteMin: $('#eqMin').value, limiteMax: $('#eqMax').value,
        freqPorDia: $('#eqFreq').value, horarios: horarioModo === 'nenhum' ? null : horariosAtuais,
        modo: $('#eqModo').value, sensorId: $('#eqSensor').value.trim(),
        estabelecimentoId: lerEstabelecimento('eqEst'),
        tuyaAccessId: $('#eqTuyaAccessId').value.trim(), tuyaAccessSecret: $('#eqTuyaAccessSecret').value,
        tuyaDeviceId: lerTuyaDeviceId(), tuyaRegiao: $('#eqTuyaRegiao').value,
        tuyaDpCode: $('#eqTuyaDpCode').value.trim(), tuyaEscala: $('#eqTuyaEscala').value,
        tuyaAmbiente: auxDetectado.tuyaAmbiente, tuyaUmidade: auxDetectado.tuyaUmidade, tuyaBateria: auxDetectado.tuyaBateria };
      if (ed) payload.id = e.id;
      try { await DB.saveEquipamento(cid, payload); closeModal(); toast('Equipamento salvo.'); cadEquipamentos(); }
      catch (err) { toast(err.message, true); }
    };
  }
