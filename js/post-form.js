/* ==========================================================================
   LOOK & FIND  |  js/post-form.js
   --------------------------------------------------------------------------
   PURPOSE : The "Report a Lost Item" and "Report a Found Item" forms.
             One script serves both pages (<body data-type="lost|found">),
             and the same form is reused for editing (?edit=POST_ID).
   FLOW    : build the form -> choose a photo (preview) -> validate ->
             U.posts.create() / U.posts.update() -> redirect with a message.
   ========================================================================== */
(function (U) {
  'use strict';

  var el = U.ui.el, icon = U.ui.icon;

  /* Wording that differs between the two forms. */
  var COPY = {
    lost: {
      title: 'Report a Lost Item', editTitle: 'Edit lost item report',
      locationLabel: 'Where did you last see it?', dateLabel: 'Date lost',
      extraLabel: 'Additional identifying information (optional)',
      extraHelp: 'Marks, scratches, stickers, serial number, contents...',
      descHelp: 'Colour, brand, size and anything else that makes it recognisable.',
      publish: 'Publish report', mine: 'my-lost-items.html', after: 'index.html'
    },
    found: {
      title: 'Report a Found Item', editTitle: 'Edit found item report',
      locationLabel: 'Where did you find it?', dateLabel: 'Date found',
      extraLabel: 'Additional information (optional)',
      extraHelp: 'Where it is being kept, or how to reach you. Do not reveal identifying details.',
      descHelp: 'Describe it in general terms only. Keep one identifying detail to yourself.',
      publish: 'Publish report', mine: 'my-found-items.html', after: 'index.html#found'
    }
  };


  /* ---------- FORM FIELD BUILDERS -------------------------------------------- */

  /* Wraps an input with its label, optional help text and error line. */
  function field(label, name, control, help) {
    return el('div', { class: 'field' },
      el('label', { for: name }, label),
      control,
      help ? el('p', { class: 'field-help' }, help) : null,
      el('p', { class: 'field-error', 'data-error-for': name, role: 'alert' }));
  }

  function textInput(name, value, extra) {
    return el('input', Object.assign({ class: 'input', id: name, name: name, value: value || '', autocomplete: 'off' }, extra || {}));
  }

  /* Photo chooser with live preview and a remove button. */
  function photoPicker(initialImage, onChange) {
    var input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'sr-only', id: 'photo' });
    var area = el('label', { class: 'upload', for: 'photo' });
    var removeButton = el('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Remove photo');
    var wrap = el('div', { class: 'field' }, el('label', { for: 'photo' }, 'Photo (optional)'), area, input,
      el('p', { class: 'field-help' }, 'A clear photo helps the right person recognise it. JPG, PNG or WebP.'));

    /* Show either the chosen picture or the "add a photo" prompt. */
    function show(image) {
      if (image) {
        area.replaceChildren(el('img', { src: image, alt: 'Selected item photo' }));
        wrap.append(removeButton);
      } else {
        area.replaceChildren(icon('image-plus'), el('span', null, 'Tap to add a photo'));
        removeButton.remove();
      }
      U.ui.refreshIcons();
    }

    input.addEventListener('change', async function () {
      var file = input.files[0];
      if (!file) return;
      try {
        var image = await U.ui.readImage(file, { max: 900 });     // validates type and size, then shrinks
        show(image); onChange(image);
      } catch (err) {
        input.value = '';
        U.ui.toast(err.message, 'error');
      }
    });
    removeButton.addEventListener('click', function () { input.value = ''; show(''); onChange(''); });

    show(initialImage);
    return wrap;
  }


  /* ---------- PAGE SETUP ----------------------------------------------------- */
  function init() {
    var host = document.getElementById('post-form-root');
    var type = document.body.dataset.type;                 // "lost" or "found"
    var copy = COPY[type];
    var me = U.currentUser();
    if (!host || !me || !copy) return;

    // Editing? Load the post, but only if it belongs to this user.
    var editId = new URLSearchParams(location.search).get('edit');
    var existing = null;
    if (editId) {
      existing = U.posts.byId(editId);
      if (!existing || existing.userId !== me.id || existing.type !== type) {
        U.ui.flash('You can only edit your own posts.');
        return location.replace(copy.mine);
      }
    }
    var v = existing || {};

    // The photo is tracked outside the form: undefined = unchanged, "" = removed
    var image = existing ? undefined : '';
    var picker = photoPicker(existing ? existing.image : '', function (value) { image = value; });

    // Category dropdown
    var categorySelect = el('select', { class: 'input', id: 'category', name: 'category' },
      el('option', { value: '' }, 'Choose a category'),
      U.posts.CATEGORIES.map(function (c) { return el('option', { value: c.name, selected: v.category === c.name }, c.name); }));

    // Found items: remind the finder to keep one detail private (security)
    var securityNote = type === 'found'
      ? el('div', { class: 'callout', role: 'note' }, icon('shield-check'),
          el('p', null, 'Protect the real owner. Leave out one identifying detail (a serial number, wallpaper, contents or a mark) so you can check who the owner is when they claim it.'))
      : null;

    var form = el('form', { class: 'panel form-card', novalidate: true },
      securityNote,
      el('p', { class: 'form-alert', 'data-error-for': 'form', role: 'alert' }),
      field('Item name', 'itemName', textInput('itemName', v.itemName, { maxlength: 80, required: true })),
      field('Category', 'category', categorySelect),
      picker,
      field('Description', 'description',
        el('textarea', { class: 'input', id: 'description', name: 'description', maxlength: 1000, required: true }, v.description || ''), copy.descHelp),
      field('Tags (optional)', 'tags',
        textInput('tags', (v.tags || []).map(function (t) { return '#' + t; }).join(' '), { placeholder: '#keys #blue #library', maxlength: 120 }),
        'Up to 5 short keywords so people can find similar posts, e.g. #laptop #blue.'),
      el('div', { class: 'form-row two' },
        field(copy.locationLabel, 'location', textInput('location', v.location, { maxlength: 120, required: true })),
        field(copy.dateLabel, 'date', textInput('date', v.date, { type: 'date', max: U.posts.today(), required: true }))),
      field(copy.extraLabel, 'extraInfo',
        el('textarea', { class: 'input short', id: 'extraInfo', name: 'extraInfo', maxlength: 300 }, v.extraInfo || ''), copy.extraHelp),
      el('div', { class: 'row' },
        el('button', { class: 'btn', type: 'submit' }, existing ? 'Save changes' : copy.publish),
        el('a', { class: 'btn btn-ghost', href: existing ? copy.mine : 'index.html' }, 'Cancel')));

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var values = U.auth.values(form);
      if (image !== undefined) values.image = image;       // only send the photo if it changed

      var result = existing ? U.posts.update(existing.id, values) : U.posts.create(type, values);
      if (!result.ok) return U.auth.showErrors(form, result.errors);

      U.ui.flash(existing ? 'Your changes were saved.' : 'Your report is live.');
      location.href = existing ? copy.mine : copy.after;
    });

    host.replaceChildren(
      el('div', { class: 'section-head' }, el('h1', null, existing ? copy.editTitle : copy.title)),
      form);
    U.ui.refreshIcons();
  }

  U.postForm = { init: init };
})(window.UCLF);
