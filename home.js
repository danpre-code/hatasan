AOS.init({ once: true, offset: 100, duration: 800, easing: 'ease-out-cubic',
    disable: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches });

        const navbar = document.getElementById('navbar');
        const navLogo = document.getElementById('nav-logo-container');
        const heroLogo = document.getElementById('hero-logo-container');

        let navFrame = 0;
        function updateNavbar() {
            navFrame = 0;
            if (window.scrollY > 50) {
                navbar.classList.add('nav-scrolled');
                navbar.classList.remove('py-6');
                navbar.classList.add('py-4');
            } else {
                navbar.classList.remove('nav-scrolled');
                navbar.classList.add('py-6');
                navbar.classList.remove('py-4');
            }

            if (heroLogo) {
                const heroLogoRect = heroLogo.getBoundingClientRect();
                if (heroLogoRect.bottom < 50) {
                    navLogo.classList.add('show-logo');
                } else {
                    navLogo.classList.remove('show-logo');
                }
            }
        }
        window.addEventListener('scroll', () => {
            if (!navFrame) navFrame = requestAnimationFrame(updateNavbar);
        }, { passive: true });

        // --- GESTIONE CAROSELLO ORIZZONTALE (LOOP INFINITO) ---
        const carousel = document.getElementById('horizontal-carousel');
        let isHovered = false;
        const speed = 1.0; 

        if (carousel) {
            const items = Array.from(carousel.children);
            items.forEach(item => {
                const clone = item.cloneNode(true);
                carousel.appendChild(clone);
            });

            let resetPoint = 0;
            function calculateResetPoint() {
                const firstOriginal = carousel.children[0];
                const firstClone = carousel.children[items.length];
                resetPoint = firstClone.offsetLeft - firstOriginal.offsetLeft;
            }
            
            window.addEventListener('load', calculateResetPoint);
            window.addEventListener('resize', calculateResetPoint);
            calculateResetPoint();

            carousel.addEventListener('mouseenter', () => isHovered = true);
            carousel.addEventListener('mouseleave', () => isHovered = false);

            carousel.addEventListener('touchstart', () => isHovered = true, {passive: true});
            carousel.addEventListener('touchend', () => {
                setTimeout(() => { isHovered = false; }, 1000);
            }, {passive: true});

            let frame = 0;
            let visible = false;
            const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
            function autoScroll() {
                frame = 0;
                if(!isHovered && carousel && resetPoint > 0) {
                    carousel.scrollLeft += speed;
                    
                    if (carousel.scrollLeft >= resetPoint) {
                        carousel.scrollLeft -= resetPoint;
                    }
                }
                if (visible && !document.hidden && !reducedMotion.matches) {
                    frame = requestAnimationFrame(autoScroll);
                }
            }
            function updateAnimation() {
                if (frame) cancelAnimationFrame(frame);
                frame = 0;
                if (visible && !document.hidden && !reducedMotion.matches) {
                    frame = requestAnimationFrame(autoScroll);
                }
            }
            new IntersectionObserver(([entry]) => {
                visible = entry.isIntersecting;
                updateAnimation();
            }).observe(carousel);
            document.addEventListener('visibilitychange', updateAnimation);
            reducedMotion.addEventListener('change', updateAnimation);
        }

        // Stop decoding decorative video when it cannot be seen.
        const video = document.querySelector('.hero-video');
        if (video) {
            const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
            const connection = navigator.connection;
            let inView = true;
            function updateVideo() {
                if (!inView || document.hidden || motion.matches || connection?.saveData) video.pause();
                else {
                    if (!video.querySelector('source[src]')) {
                        video.querySelectorAll('source[data-src]').forEach(source => { source.src = source.dataset.src; });
                        video.load();
                    }
                    video.play().catch(() => {}); // Autoplay can be denied by browser policy.
                }
            }
            new IntersectionObserver(([entry]) => {
                inView = entry.isIntersecting;
                updateVideo();
            }).observe(video);
            document.addEventListener('visibilitychange', updateVideo);
            motion.addEventListener('change', updateVideo);
            connection?.addEventListener('change', updateVideo);
            updateVideo();
        }
