        let menuData = [];

        let cart = {};
        let serviceMode = 'pickup';
        let selectedTime = '';
        let currentModalDish = null;
        let currentModalQty = 1;
        let searchQuery = '';
        let activeCategoryId = menuData[0]?.id || '';
        let isManualScrolling = false;

        let DELIVERY_FEE = 0;
        let MIN_DELIVERY_ORDER = 30;

        function formatPrice(num) {
            return '€ ' + num.toFixed(2).replace('.', ',');
        }

        // All target elements precede this script: render before the first paint,
        // without waiting for deferred navigation/booking scripts.
        renderCategoryNav();
        renderMenu();
        renderCart();
        initScrollSpy();

        function renderCategoryNav() {
            if (!menuData.some(c => c.id === activeCategoryId)) activeCategoryId = menuData[0]?.id || '';
            const nav = document.getElementById('category-nav');
            nav.innerHTML = menuData.map((cat, idx) => `
                <a href="#sec-${cat.id}" 
                   id="pill-${cat.id}"
                   onclick="scrollToCategory(event, '${cat.id}')"
                   class="cat-pill ${cat.id === activeCategoryId ? 'active' : ''} text-[11px] md:text-xs uppercase tracking-[0.14em] px-3.5 py-1.5 rounded-full border border-white/15 text-gray-300 hover:border-[var(--accent-gold)]/50">
                    ${escapeOrderHtml(cat.title)}
                </a>
            `).join('');
        }

        function setActivePill(catId) {
            if (!catId || activeCategoryId === catId) return;
            activeCategoryId = catId;

            document.querySelectorAll('.cat-pill').forEach(pill => {
                pill.classList.remove('active');
            });

            const activePill = document.getElementById(`pill-${catId}`);
            const nav = document.getElementById('category-nav');
            if (activePill && nav) {
                activePill.classList.add('active');
                const targetScrollLeft = activePill.offsetLeft - (nav.clientWidth / 2) + (activePill.clientWidth / 2);
                nav.scrollTo({ left: Math.max(0, targetScrollLeft), behavior: 'smooth' });
            }
        }

        function scrollToCategory(e, catId) {
            e.preventDefault();
            const target = document.getElementById(`sec-${catId}`);
            if (target) {
                isManualScrolling = true;
                setActivePill(catId);

                const isMobile = window.innerWidth < 768;
                const offset = isMobile ? 130 : 155;
                const elementPosition = target.getBoundingClientRect().top + window.pageYOffset;
                window.scrollTo({ top: elementPosition - offset, behavior: 'smooth' });

                setTimeout(() => { isManualScrolling = false; }, 650);
            }
        }

        function renderMenu() {
            const container = document.getElementById('menu-container');
            const q = searchQuery.trim().toLowerCase();

            let html = '';
            menuData.forEach(cat => {
                const filteredItems = cat.items.filter(item => 
                    item.name.toLowerCase().includes(q) || 
                    item.desc.toLowerCase().includes(q)
                );

                if (filteredItems.length === 0) return;

                html += `
                    <section id="sec-${cat.id}" data-cat-id="${cat.id}" class="menu-section scroll-mt-36">
                        <div class="flex items-center justify-between border-b border-white/10 pb-2.5 mb-4">
                            <h2 class="text-lg md:text-2xl zuma-font text-white tracking-wider">${escapeOrderHtml(cat.title)}</h2>
                            <span class="text-[10px] uppercase tracking-widest text-[var(--accent-gold)]">${filteredItems.length} piatti</span>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5 md:gap-4">
                            ${filteredItems.map(item => renderDishCard(item, cat.title)).join('')}
                        </div>
                    </section>
                `;
            });

            if (!html) {
                html = `
                    <div class="text-center py-16 bg-zinc-950 border border-white/5 rounded-xl">
                        <p class="text-gray-400 text-sm mb-3">Nessun piatto trovato per "${escapeOrderHtml(searchQuery)}"</p>
                        <button type="button" onclick="clearSearch()" class="text-xs uppercase tracking-widest text-[var(--accent-gold)] border-b border-[var(--accent-gold)] pb-0.5">Mostra tutto il menu</button>
                    </div>
                `;
            }

            container.innerHTML = html;
        }

        function renderDishCard(item, catTitle) {
            const inCartQty = cart[item.id] ? cart[item.id].qty : 0;
            const hasNote = cart[item.id] && cart[item.id].note ? true : false;

            return `
                <div id="card-${item.id}"
                     onclick="openDishModal('${item.id}')" 
                     class="dish-card ${inCartQty > 0 ? 'in-cart' : ''} rounded-xl p-4 flex flex-col justify-between cursor-pointer group">
                    <div>
                        <div class="flex items-start justify-between gap-3 mb-1">
                            <h3 class="text-sm md:text-base font-medium text-white group-hover:text-[var(--accent-gold)] transition-colors tracking-wide">
                                ${escapeOrderHtml(item.name)}
                            </h3>
                            <span class="text-sm font-semibold text-[var(--accent-gold)] shrink-0">
                                ${formatPrice(item.price)}
                            </span>
                        </div>
                        ${item.image_url ? `<img src="${escapeOrderHtml(item.image_url)}" alt="" loading="lazy" class="order-dish-image">` : ''}
                        ${item.allergens ? `<p class="order-allergens">${escapeOrderHtml(item.allergens)}</p>` : ''}
                        ${!item.available ? `<p class="order-error">Esaurito</p>` : ''}
                        ${item.desc ? `<p class="text-xs text-gray-400 font-light leading-relaxed line-clamp-2 mb-3">${escapeOrderHtml(item.desc)}</p>` : '<div class="mb-2"></div>'}
                    </div>

                    <div class="flex items-center justify-between pt-2 border-t border-white/5">
                        <span id="card-note-${item.id}" class="text-[10px] text-gray-500 uppercase tracking-widest">
                            ${hasNote ? '✓ Nota aggiunta' : 'Personalizza / Note'}
                        </span>

                        <div id="card-action-${item.id}" onclick="event.stopPropagation()">
                            ${renderCardActionHtml(item.id, inCartQty)}
                        </div>
                    </div>
                </div>
            `;
        }

        function renderCardActionHtml(itemId, inCartQty) {
            if (inCartQty === 0) {
                return `
                    <button type="button" onclick="quickAdd(event, '${itemId}')" 
                            class="w-8 h-8 rounded-full bg-zinc-900 border border-white/20 hover:border-[var(--accent-gold)] active:bg-[var(--accent-gold)] active:text-black text-white flex items-center justify-center transition-colors"
                            aria-label="Aggiungi al carrello">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                    </button>
                `;
            }
            return `
                <div class="flex items-center gap-2 bg-black border border-[var(--accent-gold)]/60 rounded-full px-2 py-0.5">
                    <button type="button" onclick="updateQty('${itemId}', -1)" class="w-6 h-6 text-gray-300 hover:text-[var(--accent-gold)] font-bold text-xs">−</button>
                    <span class="text-xs font-semibold text-[var(--accent-gold)] min-w-[16px] text-center">${inCartQty}</span>
                    <button type="button" onclick="updateQty('${itemId}', 1)" class="w-6 h-6 text-gray-300 hover:text-[var(--accent-gold)] font-bold text-xs">+</button>
                </div>
            `;
        }

        function updateSingleDishCardDOM(itemId) {
            const card = document.getElementById(`card-${itemId}`);
            if (!card) return;

            const inCartQty = cart[itemId] ? cart[itemId].qty : 0;
            const hasNote = cart[itemId] && cart[itemId].note ? true : false;

            if (inCartQty > 0) {
                card.classList.add('in-cart');
            } else {
                card.classList.remove('in-cart');
            }

            const noteEl = document.getElementById(`card-note-${itemId}`);
            if (noteEl) {
                noteEl.textContent = hasNote ? '✓ Nota aggiunta' : 'Personalizza / Note';
            }

            const actionEl = document.getElementById(`card-action-${itemId}`);
            if (actionEl) {
                actionEl.innerHTML = renderCardActionHtml(itemId, inCartQty);
            }
        }

        function findDishById(id) {
            for (const cat of menuData) {
                const found = cat.items.find(i => i.id === id);
                if (found) return found;
            }
            return null;
        }

        function quickAdd(e, itemId) {
            e.stopPropagation();
            updateQty(itemId, 1);
        }

        function updateQty(itemId, delta) {
            if (guardOrderChange()) return;
            const dish = findDishById(itemId);
            if (!dish && !cart[itemId]) return;

            if (delta > 0 && (!dish?.available || (cart[itemId]?.qty || 0) >= 50)) return;
            if (!cart[itemId]) {
                if (delta > 0) {
                    cart[itemId] = { item: dish, qty: delta, note: '' };
                }
            } else {
                cart[itemId].qty += delta;
                if (cart[itemId].qty <= 0) {
                    delete cart[itemId];
                }
            }

            updateSingleDishCardDOM(itemId);
            renderCart();
        }

        function openDishModal(itemId, catTitle) {
            if (guardOrderChange()) return;
            const dish = findDishById(itemId);
            if (!dish || !dish.available) return;

            currentModalDish = dish;
            currentModalQty = cart[itemId] ? cart[itemId].qty : 1;

            document.getElementById('modal-dish-category').textContent = menuData.find(c=>c.items.some(i=>i.id===itemId))?.title || '';
            document.getElementById('modal-dish-name').textContent = dish.name;
            document.getElementById('modal-dish-desc').textContent = dish.desc || 'Preparato fresco al momento dai nostri chef.';
            document.getElementById('modal-dish-price').textContent = formatPrice(dish.price);
            document.getElementById('modal-dish-note').value = cart[itemId] ? cart[itemId].note : '';
            document.getElementById('modal-dish-qty').textContent = currentModalQty;
            document.getElementById('modal-btn-total').textContent = formatPrice(dish.price * currentModalQty);

            const modal = document.getElementById('dish-modal');
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        function closeDishModal() {
            const modal = document.getElementById('dish-modal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
            currentModalDish = null;
        }

        function changeModalQty(delta) {
            if (!currentModalDish) return;
            currentModalQty = Math.min(50, Math.max(1, currentModalQty + delta));
            document.getElementById('modal-dish-qty').textContent = currentModalQty;
            document.getElementById('modal-btn-total').textContent = formatPrice(currentModalDish.price * currentModalQty);
        }

        function confirmModalAdd() {
            if (guardOrderChange()) return;
            if (!currentModalDish) return;
            const dishId = currentModalDish.id;
            const note = document.getElementById('modal-dish-note').value.trim();
            cart[dishId] = {
                item: currentModalDish,
                qty: currentModalQty,
                note: note
            };
            closeDishModal();
            updateSingleDishCardDOM(dishId);
            renderCart();
        }

        function renderCart() {
            const entries = Object.values(cart);
            const totalItems = entries.reduce((acc, c) => acc + c.qty, 0);
            const subtotal = entries.reduce((acc, c) => acc + (c.item.price * c.qty), 0);
            const deliveryCost = (serviceMode === 'delivery' && totalItems > 0) ? DELIVERY_FEE : 0;
            const finalTotal = subtotal + deliveryCost;

            const modeLabel = serviceMode === 'pickup' ? 'Ritiro' : 'Consegna';
            const subtitleText = `${modeLabel} • ${selectedTime}`;
            document.getElementById('desktop-cart-subtitle').textContent = subtitleText;
            document.getElementById('mobile-cart-subtitle').textContent = subtitleText;

            document.getElementById('desktop-cart-badge').textContent = `${totalItems} art.`;
            document.getElementById('desktop-subtotal').textContent = formatPrice(subtotal);
            document.getElementById('desktop-total').textContent = formatPrice(finalTotal);
            document.getElementById('mobile-total').textContent = formatPrice(finalTotal);
            document.getElementById('mobile-bar-count').textContent = totalItems;
            document.getElementById('mobile-bar-total').textContent = formatPrice(finalTotal);

            const delRowDesk = document.getElementById('desktop-delivery-row');
            const delRowMob = document.getElementById('mobile-delivery-row');
            if (serviceMode === 'delivery' && totalItems > 0) {
                delRowDesk.classList.remove('hidden');
                delRowDesk.classList.add('flex');
                delRowMob.classList.remove('hidden');
                delRowMob.classList.add('flex');
            } else {
                delRowDesk.classList.add('hidden');
                delRowDesk.classList.remove('flex');
                delRowMob.classList.add('hidden');
                delRowMob.classList.remove('flex');
            }

            const isBelowDeliveryMin = serviceMode === 'delivery' && totalItems > 0 && subtotal < MIN_DELIVERY_ORDER;
            const warnDesk = document.getElementById('desktop-min-order-warning');
            const warnMob = document.getElementById('mobile-min-order-warning');

            if (isBelowDeliveryMin) {
                const diff = formatPrice(MIN_DELIVERY_ORDER - subtotal);
                const msg = `Mancano ${diff} per raggiungere l'ordine minimo di 30,00 € per la consegna.`;
                warnDesk.textContent = msg;
                warnMob.textContent = msg;
                warnDesk.classList.remove('hidden');
                warnMob.classList.remove('hidden');
            } else {
                warnDesk.classList.add('hidden');
                warnMob.classList.add('hidden');
            }

            const desktopBtn = document.getElementById('desktop-checkout-btn');
            const mobileBtn = document.getElementById('mobile-checkout-btn');
            const canCheckout = totalItems > 0 && !isBelowDeliveryMin;
            desktopBtn.disabled = !canCheckout;
            mobileBtn.disabled = !canCheckout;

            let itemsHtml = '';
            if (entries.length === 0) {
                itemsHtml = `
                    <div class="text-center py-10">
                        <svg class="w-10 h-10 text-zinc-700 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
                        <p class="text-xs text-gray-500">Il tuo carrello è vuoto.</p>
                        <p class="text-[11px] text-gray-600 mt-1">Aggiungi i tuoi piatti preferiti dal menu.</p>
                    </div>
                `;
            } else {
                itemsHtml = entries.map(({ item, qty, note }) => `
                    <div class="flex items-start justify-between gap-3 pb-3 border-b border-white/5 last:border-none last:pb-0">
                        <div class="flex-1">
                            <h4 class="text-xs font-medium text-white">${escapeOrderHtml(item.name)}</h4>
                            ${note ? `<p class="text-[10px] text-[var(--accent-gold)] italic mt-0.5">"${escapeOrderHtml(note)}"</p>` : ''}
                            <span class="text-xs text-gray-400 block mt-1">${formatPrice(item.price * qty)}</span>
                        </div>
                        <div class="flex items-center gap-2 bg-zinc-900 border border-white/10 rounded-lg px-2 py-1">
                            <button type="button" onclick="updateQty('${item.id}', -1)" class="text-gray-400 hover:text-white text-xs font-bold px-1">−</button>
                            <span class="text-xs font-semibold text-[var(--accent-gold)] min-w-[14px] text-center">${qty}</span>
                            <button type="button" onclick="updateQty('${item.id}', 1)" class="text-gray-400 hover:text-white text-xs font-bold px-1">+</button>
                        </div>
                    </div>
                `).join('');
            }

            document.getElementById('desktop-cart-items').innerHTML = itemsHtml;
            document.getElementById('mobile-cart-items').innerHTML = itemsHtml;
            persistOrderDraft();
        }

        function setServiceMode(mode, availability) {
            if (mode !== serviceMode && guardOrderChange()) return;
            serviceMode = mode;
            const btnPickup = document.getElementById('btn-pickup');
            const btnDelivery = document.getElementById('btn-delivery');

            if (mode === 'pickup') {
                btnPickup.className = "flex-1 sm:flex-initial px-4 py-2 rounded-md text-xs uppercase tracking-widest font-medium transition-all bg-[var(--accent-gold)] text-black";
                btnDelivery.className = "flex-1 sm:flex-initial px-4 py-2 rounded-md text-xs uppercase tracking-widest font-medium transition-all text-gray-400 hover:text-white";
            } else {
                btnDelivery.className = "flex-1 sm:flex-initial px-4 py-2 rounded-md text-xs uppercase tracking-widest font-medium transition-all bg-[var(--accent-gold)] text-black";
                btnPickup.className = "flex-1 sm:flex-initial px-4 py-2 rounded-md text-xs uppercase tracking-widest font-medium transition-all text-gray-400 hover:text-white";
            }
            renderCart();
            if (availability) { availabilityRequest++; applyOrderAvailability(availability); return; }
            return loadAvailability();
        }

        function updateTimeSlot(val) {
            selectedTime = document.getElementById('order-date').value + ' · ' + val;
            renderCart();
        }

        function toggleMobileSearch(forceState) {
            const bar = document.getElementById('mobile-search-bar');
            const input = document.getElementById('search-input-mobile');
            const shouldShow = typeof forceState === 'boolean' ? forceState : bar.classList.contains('hidden');
            if (shouldShow) {
                bar.classList.remove('hidden');
                setTimeout(() => input.focus(), 50);
            } else {
                bar.classList.add('hidden');
            }
        }

        function handleSearch(val) {
            searchQuery = val;
            const deskInput = document.getElementById('search-input-desktop');
            const mobInput = document.getElementById('search-input-mobile');
            if (deskInput && deskInput.value !== val) deskInput.value = val;
            if (mobInput && mobInput.value !== val) mobInput.value = val;

            const clearBtn = document.getElementById('clear-search-desktop');
            if (clearBtn) {
                if (val.trim().length > 0) {
                    clearBtn.classList.remove('hidden');
                } else {
                    clearBtn.classList.add('hidden');
                }
            }
            renderMenu();
        }

        function clearSearch() {
            searchQuery = '';
            const deskInput = document.getElementById('search-input-desktop');
            const mobInput = document.getElementById('search-input-mobile');
            if (deskInput) deskInput.value = '';
            if (mobInput) mobInput.value = '';
            const clearBtn = document.getElementById('clear-search-desktop');
            if (clearBtn) clearBtn.classList.add('hidden');
            renderMenu();
        }

        function toggleMobileCart(show) {
            const drawer = document.getElementById('mobile-cart-drawer');
            if (show) {
                drawer.classList.remove('hidden');
            } else {
                drawer.classList.add('hidden');
            }
        }

        function closeCheckoutModal() {
            const modal = document.getElementById('checkout-modal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }

        // ScrollSpy ottimizzato con requestAnimationFrame e listener passivo
        function initScrollSpy() {
            let ticking = false;
            window.addEventListener('scroll', () => {
                if (isManualScrolling) return;
                if (!ticking) {
                    window.requestAnimationFrame(() => {
                        const sections = document.querySelectorAll('.menu-section');
                        let currentCatId = '';

                        for (let i = 0; i < sections.length; i++) {
                            const top = sections[i].getBoundingClientRect().top;
                            if (top <= 180) {
                                currentCatId = sections[i].getAttribute('data-cat-id');
                            } else {
                                break;
                            }
                        }

                        if (currentCatId) {
                            setActivePill(currentCatId);
                        }
                        ticking = false;
                    });
                    ticking = true;
                }
            }, { passive: true });
        }

