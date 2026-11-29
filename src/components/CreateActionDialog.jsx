import { useEffect, useRef, useState } from 'react';
import {
  CREATE_CATEGORIES,
  NOTE_MIN,
  defaultActionDue,
  validateNewAction
} from '../lib/actionQueue.js';

const initialValues = (today) => ({
  customerId: '',
  category: CREATE_CATEGORIES[0].key,
  due: defaultActionDue(today),
  note: ''
});

export default function CreateActionDialog({ subscribers, today, onClose, onCreate }) {
  const dialogRef = useRef(null);
  const customerRef = useRef(null);
  const categoryRef = useRef(null);
  const dueRef = useRef(null);
  const noteRef = useRef(null);
  const fieldRefs = {
    customerId: customerRef,
    category: categoryRef,
    due: dueRef,
    note: noteRef
  };

  const [values, setValues] = useState(() => initialValues(today));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    customerRef.current?.focus();
  }, []);

  const close = () => dialogRef.current?.close();

  const handleBackdrop = (event) => {
    if (event.target === event.currentTarget) close();
  };

  const changeField = (field) => (event) => {
    const { value } = event.target;
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setFormError('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const customerById = new Map(subscribers.map((customer) => [customer.id, customer]));
    const result = validateNewAction(values, { customerById });
    if (!result.ok) {
      setErrors(result.errors);
      setFormError(result.errors[result.firstInvalid] || 'Formu kontrol edin.');
      fieldRefs[result.firstInvalid]?.current?.focus();
      return;
    }
    setErrors({});
    setFormError('');
    onCreate(result.value);
  };

  return (
    <dialog
      className="modal-dialog"
      ref={dialogRef}
      aria-labelledby="create-action-title"
      aria-describedby="create-action-hint"
      onClose={onClose}
      onClick={handleBackdrop}
    >
      <form className="modal-inner" id="create-action-form" onSubmit={handleSubmit} noValidate>
        <header className="dialog-head">
          <div>
            <h2 id="create-action-title">Yeni aksiyon</h2>
            <p className="meta">Kuyruğa operasyon aksiyonu ekle</p>
          </div>
          <button
            className="icon-btn"
            type="button"
            aria-label="Yeni aksiyon penceresini kapat"
            onClick={close}
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
          </button>
        </header>

        <p className="field-error create-action-error" aria-live="polite">{formError}</p>

        <div className="modal-fields">
          <div className="modal-field">
            <label htmlFor="create-action-customer">Abone</label>
            <select
              className="select"
              id="create-action-customer"
              ref={customerRef}
              required
              value={values.customerId}
              aria-invalid={errors.customerId ? 'true' : undefined}
              aria-describedby="create-action-customer-error"
              onChange={changeField('customerId')}
            >
              <option value="">Abone seçin</option>
              {subscribers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name} · Risk {customer.risk}
                </option>
              ))}
            </select>
            <p className="field-error" id="create-action-customer-error">{errors.customerId || ''}</p>
          </div>

          <div className="create-action-row">
            <div className="modal-field">
              <label htmlFor="create-action-category">Kategori</label>
              <select
                className="select"
                id="create-action-category"
                ref={categoryRef}
                required
                value={values.category}
                aria-invalid={errors.category ? 'true' : undefined}
                aria-describedby="create-action-category-error"
                onChange={changeField('category')}
              >
                {CREATE_CATEGORIES.map((item) => (
                  <option key={item.key} value={item.key}>{item.label}</option>
                ))}
              </select>
              <p className="field-error" id="create-action-category-error">{errors.category || ''}</p>
            </div>

            <div className="modal-field">
              <label htmlFor="create-action-due">Hedef tarih</label>
              <input
                className="date-input"
                id="create-action-due"
                ref={dueRef}
                type="date"
                required
                value={values.due}
                aria-invalid={errors.due ? 'true' : undefined}
                aria-describedby="create-action-due-error"
                onChange={changeField('due')}
              />
              <p className="field-error" id="create-action-due-error">{errors.due || ''}</p>
            </div>
          </div>

          <div className="modal-field">
            <label htmlFor="create-action-note">Operasyon notu</label>
            <textarea
              id="create-action-note"
              ref={noteRef}
              rows="3"
              required
              placeholder="Örn. 24 Kasım partisine telafi kutusu eklenmeli, kargo takip kodu paylaşılacak."
              spellCheck="false"
              value={values.note}
              aria-invalid={errors.note ? 'true' : undefined}
              aria-describedby="create-action-note-hint create-action-note-error"
              onChange={changeField('note')}
            />
            <p className="field-hint" id="create-action-note-hint">
              Aksiyonu oluşturmak için en az {NOTE_MIN} karakterlik not gerekir.
            </p>
            <p className="field-error" id="create-action-note-error">{errors.note || ''}</p>
          </div>
        </div>

        <div className="dialog-actions modal-actions">
          <button className="btn" type="button" onClick={close}>Vazgeç</button>
          <button className="btn primary" type="submit">Kuyruğa ekle</button>
        </div>
        <p className="dialog-hint" id="create-action-hint">
          Bu demo yalnızca oturum içi kuyruğu günceller; sayfa yenilendiğinde sıfırlanır.
        </p>
      </form>
    </dialog>
  );
}
