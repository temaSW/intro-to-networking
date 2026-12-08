let feedbackId=0;
// Feedback is attached to the control so it is read along with its label.
export function applyFeedback(form,result){
  for(const control of form.querySelectorAll('[data-feedback-key]')){
    let hint=control.parentElement.querySelector('.iprs-field-feedback');
    if(!hint){hint=document.createElement('small');hint.className='iprs-field-feedback';hint.id=`routing-feedback-${++feedbackId}`;control.after(hint);control.setAttribute('aria-describedby',hint.id);}
    const message=result?.errors?.[control.dataset.feedbackKey];
    control.setAttribute('aria-invalid',String(Boolean(message)));
    hint.textContent=message?`✕ ${message}`:'';
    hint.hidden=!message;
  }
}
