(async()=>{
 const draft=orderStorage.get('hs-draft');orderPending=orderStorage.get('hs-pending');
 if(draft){cart=draft.cart||{};for(const [id,value]of Object.entries(draft.fields||{})){const el=document.getElementById(id);if(el)el.value=value;}if(['pickup','delivery'].includes(draft.mode))serviceMode=draft.mode;orderPreferredSelection=draft.selection||null;}
 orderDraftReady=true;
 const receipt=orderStorage.get('hs-receipt');
 if(!receipt&&!orderPending)openOrderSetup();
 await loadOrderMenu();setServiceMode(orderPending?.mode||serviceMode);
 if(receipt)showOrderConfirmation(receipt);
 if(orderPending)openCheckoutModal();
 setInterval(()=>{loadOrderMenu();if(document.getElementById('checkout-modal').classList.contains('hidden'))loadAvailability();},30000);
 window.addEventListener('online',()=>{loadOrderMenu();loadAvailability();});
 document.addEventListener('keydown',e=>{
  if(document.getElementById('order-setup-modal').open)return;
  const modal=!document.getElementById('order-confirmation').hidden?document.getElementById('order-confirmation'):!document.getElementById('checkout-modal').classList.contains('hidden')?document.getElementById('checkout-modal'):null;
  if(!modal)return;
  if(e.key==='Escape'&&modal.id==='checkout-modal')closeCheckoutModal();
  if(e.key==='Tab'){
   const focusable=[...modal.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]')].filter(el=>el.offsetParent!==null);
   const first=focusable[0],last=focusable.at(-1);
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
  }
 });
})();
