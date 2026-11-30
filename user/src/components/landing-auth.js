/**
 * Landing Page Auth
 * Handles login, session management, and auth UI for the landing page.
 * Login state is shared with the reservation app through core/state.js.
 */
import { loginUser, signupGuest } from '../services/authService.js';
import { state, setLoginState } from '../core/state.js';

(function () {
    // ─── Modal Helpers ────────────────────────────────────────────────────────

    function showModal(id) {
        document.getElementById(id).style.display = 'flex';
    }

    function hideModal(id) {
        document.getElementById(id).style.display = 'none';
    }

    // ─── UI Sync ──────────────────────────────────────────────────────────────

    function syncUI() {
        const user = state.isLoggedIn ? state.user : null;
        const unlogged = document.getElementById('landing-auth-unlogged');
        const logged   = document.getElementById('landing-auth-logged');
        const nameEl   = document.getElementById('landing-user-name');

        if (user) {
            unlogged.style.display = 'none';
            logged.style.display   = 'block';
            nameEl.textContent = user.isStaff
                ? user.name
                : `User (${user.email || 'Community Member'})`;
        } else {
            unlogged.style.display = 'block';
            logged.style.display   = 'none';
        }
    }

    // ─── Event Listeners ─────────────────────────────────────────────────────

    function attachListeners() {
        // Login modal open/close
        document.getElementById('landing-login-btn').onclick   = () => showModal('landing-login-modal');
        document.getElementById('landing-login-close').onclick = () => hideModal('landing-login-modal');
        document.getElementById('landing-open-signup').onclick = () => {
            hideModal('landing-login-modal');
            showModal('landing-signup-modal');
        };
        document.getElementById('landing-signup-close').onclick = () => hideModal('landing-signup-modal');
        document.getElementById('landing-back-to-login').onclick = () => {
            hideModal('landing-signup-modal');
            showModal('landing-login-modal');
        };

        // User menu open/close
        document.getElementById('landing-menu-close').onclick = () => hideModal('landing-user-menu');

        // Backdrop close
        document.getElementById('landing-login-modal').onclick = (e) => {
            if (e.target.id === 'landing-login-modal') hideModal('landing-login-modal');
        };
        document.getElementById('landing-user-menu').onclick = (e) => {
            if (e.target.id === 'landing-user-menu') hideModal('landing-user-menu');
        };
        document.getElementById('landing-signup-modal').onclick = (e) => {
            if (e.target.id === 'landing-signup-modal') hideModal('landing-signup-modal');
        };

        // Profile button → populate and open user menu
        document.getElementById('landing-profile-btn').onclick = () => {
            const user = state.isLoggedIn ? state.user : null;
            if (!user) return;
            document.getElementById('landing-user-initial').textContent =
                (user.name || user.phone || 'U')[0].toUpperCase();
            document.getElementById('landing-profile-name').textContent = user.name || user.phone;
            document.getElementById('landing-profile-type').textContent = user.isStaff
                ? 'BCHS Staff Member'
                : 'Community Member';
            const staffDetails = document.getElementById('landing-profile-staff-details');
            if (staffDetails) staffDetails.style.display = user.isStaff ? 'block' : 'none';
            const phoneValue = String(user.phone || '').trim();
            const phoneLooksLikeStaffId =
                (/^[A-Za-z0-9-]+$/.test(phoneValue) && /[A-Za-z]/.test(phoneValue)) ||
                (/^\+63[A-Za-z0-9-]+$/.test(phoneValue) &&
                    /[A-Za-z]/.test(phoneValue));
            const legacyStaffId = phoneLooksLikeStaffId
                ? phoneValue.replace(/^\+63/, '')
                : '';
            document.getElementById('landing-profile-staff-id').textContent =
                user.staffId || legacyStaffId || '';
            document.getElementById('landing-profile-staff-name').textContent = user.name || '';
            document.getElementById('landing-profile-staff-email').textContent = user.email || '';
            let formattedPhone = '';
            if (/^09\d{9}$/.test(phoneValue)) {
                formattedPhone = `+63${phoneValue.slice(1)}`;
            } else if (/^9\d{9}$/.test(phoneValue)) {
                formattedPhone = `+63${phoneValue}`;
            } else if (/^\+639\d{9}$/.test(phoneValue)) {
                formattedPhone = phoneValue;
            }
            document.getElementById('landing-profile-staff-phone').textContent =
                formattedPhone || 'Not set';
            showModal('landing-user-menu');
        };

        // Logout
        document.getElementById('landing-logout-btn').onclick = () => {
            setLoginState(false);
            hideModal('landing-user-menu');
            syncUI();
            setTimeout(() => location.reload(), 1000);
        };

        // Staff toggle — swap between email and staff-ID fields
        const toggle = document.getElementById('landing-staff-toggle');
        const slider = document.getElementById('landing-slider');

        toggle.onchange = () => {
            slider.style.background = toggle.checked ? 'var(--primary-color, #800020)' : '#cbd5e1';
            document.getElementById('landing-phone-group').style.display   = toggle.checked ? 'none'  : 'block';
            document.getElementById('landing-staffid-group').style.display = toggle.checked ? 'block' : 'none';
            document.getElementById('landing-signup-prompt').style.display = toggle.checked ? 'none' : 'block';
        };

        // Login form submission
        document.getElementById('landing-login-form').onsubmit = async (e) => {
            e.preventDefault();
            await handleLogin(toggle);
        };
        document.getElementById('landing-signup-form').onsubmit = async (e) => {
            e.preventDefault();
            await handleSignup();
        };
    }

    // ─── Login Logic ──────────────────────────────────────────────────────────

    async function handleLogin(toggle) {
        const errEl = document.getElementById('landing-login-error');
        errEl.style.display = 'none';

        if (toggle.checked) {
            await handleStaffLogin(errEl);
        } else {
            await handleEmailLogin(errEl);
        }
    }

    async function processLogin(payload, errEl) {
        try {
            const user = await loginUser(payload);

            setLoginState(true, user);

            hideModal('landing-login-modal');
            syncUI();
        } catch (error) {
            errEl.textContent = error.message || 'Authentication failed.';
            errEl.style.display = 'block';
        }
    }

    async function handleSignup() {
        const errEl = document.getElementById('landing-signup-error');
        errEl.style.display = 'none';
        const rawPhone = document.getElementById('landing-signup-phone').value.trim().replace(/\s|-/g, '');
        const email = document.getElementById('landing-signup-email').value.trim().toLowerCase();

        if (!/^9\d{9}$/.test(rawPhone)) {
            errEl.textContent = 'Enter a valid PH number (e.g. 9171234567).';
            errEl.style.display = 'block';
            return;
        }
        if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errEl.textContent = 'Enter a valid email address.';
            errEl.style.display = 'block';
            return;
        }

        try {
            const user = await signupGuest({
                fullName: document.getElementById('landing-signup-name').value.trim(),
                phone: `0${rawPhone}`,
                email,
            });
            setLoginState(true, user);
            hideModal('landing-signup-modal');
            syncUI();
        } catch (error) {
            errEl.textContent = error.message || 'Unable to create your account.';
            errEl.style.display = 'block';
        }
    }

    async function handleStaffLogin(errEl) {
        const id = document.getElementById('landing-staffid').value.trim();

        if (!id) {
            errEl.textContent = 'Staff ID is required.';
            errEl.style.display = 'block';
            return;
        }

        await processLogin({ isStaff: true, staffId: id }, errEl);

    }

    async function handleEmailLogin(errEl) {
        const email = document.getElementById('landing-phone').value.trim().toLowerCase();

        if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errEl.textContent = 'Enter a valid email address.';
            errEl.style.display = 'block';
            return;
        }
        await processLogin({ isStaff: false, email }, errEl);

    }

    // ─── Init ─────────────────────────────────────────────────────────────────

    attachListeners();
    syncUI();
})();
