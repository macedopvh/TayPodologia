import { criarEditorFoto } from '../equipe/foto.mjs';
import { el, slugValido, slugDeTitulo, enderecoArtigo, preencherArtigo } from '../../blog/render.mjs';

export function instalarBlog(api) {
  const get = id => document.getElementById(id);
  const form = get('blog-form'), title = get('blog-title'), slug = get('blog-slug'), excerpt = get('blog-excerpt'), body = get('blog-body');
  const alt = get('blog-alt'), bodyAlt = get('blog-body-alt');
  const listView = get('blog-tela-lista'), textView = get('blog-tela-form'), list = get('blog-lista');
  const listMenu = get('blog-menu-lista'), newButton = get('blog-menu-novo'), refresh = get('blog-atualizar'), back = get('blog-voltar');
  const draft = get('blog-salvar'), publish = get('blog-publicar'), unpublish = get('blog-ocultar'), preview = get('blog-preview');
  const formStatus = get('blog-msg'), listStatus = get('blog-lista-status'), outcome = get('blog-retorno');
  const previewDialog = get('blog-previsao'), confirmDialog = get('blog-confirmar');
  const capa = criarEditorFoto({ prefixo: 'blog-capa', api, nome: title, acaoPreview: 'site-blog-photo-preview', slot: 'cover', width: 960, height: 540, campo: 'photo' });
  const editorial = criarEditorFoto({ prefixo: 'blog-editorial', api, nome: title, acaoPreview: 'site-blog-photo-preview', slot: 'body', width: 800, height: 600, campo: 'bodyPhoto' });
  let editing = null, ready = false, photos = false, writing = false, manualSlug = false, listVersion = 0, confirmAction = null;

  function view(isEditor) {
    listView.hidden = isEditor;
    textView.hidden = !isEditor;
    listMenu.setAttribute('aria-pressed', String(!isEditor));
    newButton.setAttribute('aria-pressed', String(isEditor));
  }
  function controls() {
    draft.disabled = publish.disabled = !ready || writing;
    // Preserve readable list and edit form if an earlier refresh temporarily failed.
    for (const btn of [listMenu, newButton, refresh, back, unpublish, preview]) btn.disabled = writing;
  }
  function showOutcome(value) {
    outcome.textContent = value;
    outcome.hidden = !value;
  }
  function loadForm(row) {
    if (writing) return;
    editing = row || null;
    manualSlug = Boolean(row);
    title.value = row?.title || '';
    slug.value = row?.slug || '';
    excerpt.value = row?.excerpt || '';
    body.value = row?.body || '';
    alt.value = row?.alt || '';
    bodyAlt.value = row?.bodyAlt || '';
    get('blog-alt-bloco').hidden = !photos && !row?.hasPhoto;
    get('blog-body-alt-bloco').hidden = !photos && !row?.hasBodyPhoto;
    void capa.reset(row || null);
    void editorial.reset(row ? { ...row, hasPhoto: row.hasBodyPhoto } : null);
    draft.textContent = row?.published ? 'Salvar alterações' : 'Salvar rascunho';
    publish.hidden = Boolean(row?.published);
    unpublish.hidden = !row?.published;
    const badge = get('blog-estado');
    badge.classList.toggle('blog-publicado', Boolean(row?.published));
    badge.textContent = row?.published ? 'Visível no blog de teste' : 'Rascunho';
    get('blog-titulo-form').textContent = row ? 'Editar artigo' : 'Novo artigo';
    formStatus.textContent = '';
    showOutcome('');
    view(true);
    controls();
    title.focus();
  }

  async function carregar() {
    if (writing) return;
    const seq = ++listVersion;
    listStatus.textContent = 'Carregando artigos…';
    try {
      const data = await api({ action: 'site-blog-list' });
      if (seq !== listVersion) return;
      if (!Array.isArray(data?.rows)) throw new Error('Não foi possível consultar os artigos.');
      photos = data.photosEnabled === true;
      ready = true;
      capa.enable(photos);
      editorial.enable(photos);
      get('blog-midia-desligada').hidden = photos;
      get('blog-alt-bloco').hidden = !photos && !editing?.hasPhoto;
      get('blog-body-alt-bloco').hidden = !photos && !editing?.hasBodyPhoto;
      list.replaceChildren(...data.rows.map(row => {
        const li = el('li', 'blog-ficha');
        const summary = el('div');
        summary.append(el('h3', '', row.title), el('p', '', row.excerpt),
          el('span', 'blog-badge' + (row.published ? ' blog-publicado' : ''), row.published ? 'Visível no blog de teste' : 'Rascunho'));
        const actions = el('div', 'blog-ficha-botoes');
        const edit = el('button', '', 'Editar');
        edit.type = 'button';
        edit.setAttribute('aria-label', 'Editar ' + row.title);
        edit.addEventListener('click', () => loadForm(row));
        actions.append(edit);
        if (row.published && slugValido(row.slug)) {
          const site = el('a', '', 'Ver no blog ↗');
          site.href = enderecoArtigo(row.slug);
          site.target = '_blank';
          site.rel = 'noopener';
          actions.append(site);
        }
        li.append(summary, actions);
        return li;
      }));
      listStatus.textContent = data.rows.length ? '' : 'Nenhum artigo cadastrado. Use “Novo artigo” para começar.';
    } catch (e) {
      if (seq === listVersion) {
        ready = false;
        listStatus.textContent = e.message;
      }
    } finally { if (seq === listVersion) controls(); }
  }
  function fields() {
    return {
      title: title.value.trim(), slug: slug.value.trim(), excerpt: excerpt.value.trim(), body: body.value.trim(),
      alt: alt.value.trim(), bodyAlt: bodyAlt.value.trim()
    };
  }
  function next(hide = false) {
    const from = hide ? editing : fields();
    const uploadFields = hide ? {} : { ...capa.payload(), ...editorial.payload() };
    return {
      action: 'site-blog-save',
      title: from.title, slug: from.slug, excerpt: from.excerpt, body: from.body,
      alt: from.alt || '', bodyAlt: from.bodyAlt || '', ...uploadFields,
      ...(editing ? { id: editing.id, rev: editing.rev } : {})
    };
  }
  function visualSrc(editor, prefix) {
    return editor.previewSrc?.() || get(prefix + '-amostra').querySelector('img')?.getAttribute('src') || '';
  }
  function photosBusy() { return capa.saving() || editorial.saving(); }
  function hasPhoto(payload, key, before) {
    return Object.hasOwn(payload, key) ? payload[key] !== null : Boolean(before);
  }
  function validar(payload, isPublished) {
    if (!payload.title || !slugValido(payload.slug)) {
      formStatus.textContent = 'Preencha título e endereço antes de salvar.';
      return false;
    }
    if (!isPublished) return true;
    if (!payload.excerpt || !payload.body) {
      formStatus.textContent = 'Preencha resumo e texto antes de publicar.';
      (payload.excerpt ? body : excerpt).focus();
      return false;
    }
    if (hasPhoto(payload, 'photo', editing?.hasPhoto) && !payload.alt) {
      formStatus.textContent = 'Descreva a capa antes de publicar.'; alt.focus(); return false;
    }
    if (hasPhoto(payload, 'bodyPhoto', editing?.hasBodyPhoto) && !payload.bodyAlt) {
      formStatus.textContent = 'Descreva a imagem no texto antes de publicar.'; bodyAlt.focus(); return false;
    }
    return true;
  }
  async function salvar(payload, published, message) {
    if (writing || !ready) return;
    writing = true;
    controls(); formStatus.textContent = 'Salvando…';
    try {
      await api({ ...payload, published });
      editing = null; form.reset();
      void capa.reset(); void editorial.reset();
      formStatus.textContent = '';
      showOutcome(message);
      view(false);
      writing = false;
      listMenu.focus();
      await carregar();
    } catch (e) { formStatus.textContent = e.message; }
    finally { writing = false; controls(); }
  }
  function confirmar(label, detail, action) {
    get('blog-confirmar-titulo').textContent = label;
    get('blog-confirmar-texto').textContent = detail;
    get('blog-confirmar-acao').textContent = label;
    confirmAction = action; confirmDialog.returnValue = '';
    confirmDialog.showModal();
  }

  title.addEventListener('input', () => { if (!manualSlug) slug.value = slugDeTitulo(title.value); });
  slug.addEventListener('input', () => { manualSlug = true; });
  confirmDialog.addEventListener('close', () => {
    const action = confirmAction;
    confirmAction = null;
    if (confirmDialog.returnValue === 'ok') action?.();
  });
  preview.addEventListener('click', () => {
    if (photosBusy()) { formStatus.textContent = 'Aguarde o recorte das imagens.'; return; }
    const record = { ...fields(), photo: visualSrc(capa, 'blog-capa'), bodyPhoto: visualSrc(editorial, 'blog-editorial') };
    preencherArtigo(get('blog-previsao-article'), record, true);
    previewDialog.showModal();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (writing || !ready) return;
    if (photosBusy()) { formStatus.textContent = 'Aguarde o recorte das imagens.'; return; }
    const isPublished = event.submitter === publish || Boolean(editing?.published);
    const payload = next();
    if (!validar(payload, isPublished)) return;
    if (isPublished) {
      const label = editing?.published ? 'Atualizar artigo' : 'Publicar artigo';
      confirmar(label, 'O resultado ficará visível no blog de homologação. O site oficial não muda.',
        () => salvar(payload, true, 'Artigo salvo e visível no blog de homologação.'));
    } else void salvar(payload, false, 'Rascunho salvo. Ainda não aparece no blog.');
  });
  unpublish.addEventListener('click', () => {
    if (!editing?.published || writing || !ready) return;
    const payload = next(true);
    confirmar('Tirar artigo do ar', 'O artigo sairá do blog de teste e voltará a ser um rascunho. Edições que ainda não foram salvas não serão aplicadas.',
      () => salvar(payload, false, 'Artigo retirado do blog e mantido como rascunho.'));
  });
  listMenu.addEventListener('click', () => { view(false); void carregar(); });
  newButton.addEventListener('click', () => loadForm(null));
  refresh.addEventListener('click', carregar);
  back.addEventListener('click', () => { view(false); listMenu.focus(); });
  controls();
  return { carregar };
}
