/**
 * Login Component
 * Handles portal authentication with email and optional staff validation.
 */
import { loginUser, signupGuest, updateGuestProfile, updateStaffProfile } from '../services/authService.js';
import { state, setLoginState } from '../core/state.js';
import { showToast } from './NotificationComponent.js';
import { isValidPHPhone, normalizePHPhone } from '../utils/dateUtils.js';

export class LoginHandler {
    constructor() {
        this.loginModal = document.getElementById('login-modal');
        this.signupModal = document.getElementById('signup-modal');
        this.userMenuModal = document.getElementById('user-menu-modal');
        this.loginForm = document.getElementById('login-form');
        this.signupForm = document.getElementById('signup-form');
        this.profileForm = document.getElementById('community-profile-form');
        this.staffToggle = document.getElementById('staff-toggle');
        this.phoneContainer = document.getElementById('phone-container');
        this.staffIdContainer = document.getElementById('staff-id-container');
        this.loginError = document.getElementById('login-error');
        
        this.unloggedContainer = document.getElementById('auth-unlogged');
        this.loggedContainer = document.getElementById('auth-logged');
        this.navUserName = document.getElementById('nav-user-name');
        
        this.init();
    }

    init() {
        this.attachEventListeners();
        this.syncUI();
    }

    attachEventListeners() {
        // Modal toggles
        document.getElementById('open-login-btn')?.addEventListener('click', () => this.open());
        document.getElementById('login-modal-close')?.addEventListener('click', () => this.close());
        document.getElementById('open-signup-btn')?.addEventListener('click', () => this.openSignup());
        document.getElementById('signup-modal-close')?.addEventListener('click', () => this.closeSignup());
        document.getElementById('back-to-login-btn')?.addEventListener('click', () => {
            this.closeSignup();
            this.open();
        });
        document.getElementById('user-profile-btn')?.addEventListener('click', () => this.openUserMenu());
        document.getElementById('user-menu-close')?.addEventListener('click', () => this.closeUserMenu());
        
        // Staff toggle logic - switch between email and ID fields
        this.staffToggle?.addEventListener('change', (e) => {
            const isStaff = e.target.checked;
            const emailInput = document.getElementById('login-email');
            const staffIdInput = document.getElementById('login-staff-id');
            
            if (isStaff) {
                // Show staff ID field, hide email field
                if (this.phoneContainer) this.phoneContainer.style.display = 'none';
                if (this.staffIdContainer) this.staffIdContainer.style.display = 'block';
                document.getElementById('signup-prompt').style.display = 'none';
                
                // Update required attributes
                if (emailInput) emailInput.removeAttribute('required');
                if (staffIdInput) staffIdInput.setAttribute('required', 'true');
            } else {
                // Show email field, hide staff ID field
                if (this.phoneContainer) this.phoneContainer.style.display = 'block';
                if (this.staffIdContainer) this.staffIdContainer.style.display = 'none';
                document.getElementById('signup-prompt').style.display = 'block';
                
                // Update required attributes
                if (emailInput) emailInput.setAttribute('required', 'true');
                if (staffIdInput) staffIdInput.removeAttribute('required');
            }
        });

        // Form Submission
        this.loginForm?.addEventListener('submit', (e) => this.handleLogin(e));
        this.signupForm?.addEventListener('submit', (e) => this.handleSignup(e));
        this.profileForm?.addEventListener('submit', (e) => this.handleProfileUpdate(e));
        document.getElementById('staff-profile-form')?.addEventListener('submit', (e) => this.handleStaffProfileUpdate(e));

        // Logout
        document.getElementById('logout-btn')?.addEventListener('click', () => this.handleLogout());

        // Close on backdrop click
        [this.loginModal, this.signupModal, this.userMenuModal].forEach(modal => {
            if (modal) {
                modal.addEventListener('click', (e) => {
                    if (e.target === modal) {
                        modal.classList.remove('active');
                    }
                });
            }
        });
    }

    open() {
        if (this.loginError) this.loginError.style.display = 'none';
        this.loginModal?.classList.add('active');
    }

    close() {
        this.loginModal?.classList.remove('active');
    }

    openSignup() {
        const email = document.getElementById('login-email')?.value.trim();
        const signupEmail = document.getElementById('signup-email');
        if (signupEmail && email) signupEmail.value = email;
        document.getElementById('signup-error').style.display = 'none';
        this.close();
        this.signupModal?.classList.add('active');
    }

    closeSignup() {
        this.signupModal?.classList.remove('active');
    }

    openUserMenu() {
        if (!state.isLoggedIn) return;
        
        const initialEl = document.getElementById('user-initial');
        const nameEl = document.getElementById('profile-name');
        const typeEl = document.getElementById('profile-type');

        if (initialEl) initialEl.textContent = (state.user?.name || state.user?.phone || 'U')[0].toUpperCase();
        if (nameEl) nameEl.textContent = state.user?.name || state.user?.phone;
        if (typeEl) typeEl.textContent = state.user?.isStaff ? `BCHS Staff Member` : 'Community Member';

        const profileSection = document.getElementById('community-profile-section');
        const staffProfileSection = document.getElementById('staff-profile-section');
        const isStaff = state.user?.isStaff === true;
        if (profileSection) {
            profileSection.style.display = isStaff ? 'none' : 'block';
        }
        if (staffProfileSection) {
            staffProfileSection.style.display = isStaff ? 'block' : 'none';
        }
        const saveButton = document.getElementById('save-profile-btn');
        saveButton.style.display = '';
        saveButton.textContent = isStaff ? 'Save Contact Number' : 'Save Changes';
        saveButton.setAttribute('form', isStaff ? 'staff-profile-form' : 'community-profile-form');
        if (!isStaff) {
            document.getElementById('profile-full-name').value = state.user?.name || '';
            document.getElementById('profile-email').value = state.user?.email || '';
            const phone = state.user?.phone || '';
            document.getElementById('profile-phone').value = phone.startsWith('0') ? phone.slice(1) : phone;
            document.getElementById('profile-update-error').style.display = 'none';
        } else {
            const storedPhone = String(state.user?.phone || '').trim();
            const legacyStaffId =
                ((/^[A-Za-z0-9-]+$/.test(storedPhone) && /[A-Za-z]/.test(storedPhone)) ||
                    (/^\+63[A-Za-z0-9-]+$/.test(storedPhone) && /[A-Za-z]/.test(storedPhone)))
                    ? storedPhone.replace(/^\+63/, '')
                    : '';
            document.getElementById('profile-staff-id').value =
                state.user?.staffId || legacyStaffId || '';
            document.getElementById('profile-staff-name').value = state.user?.name || '';
            document.getElementById('profile-staff-email').value = state.user?.email || '';
            const phone = state.user?.phone || '';
            const phoneLooksLikeStaffId =
                (/^[A-Za-z0-9-]+$/.test(phone) && /[A-Za-z]/.test(phone)) ||
                (/^\+63[A-Za-z0-9-]+$/.test(phone) && /[A-Za-z]/.test(phone));
            document.getElementById('profile-staff-phone').value = phoneLooksLikeStaffId
                ? ''
                : phone.startsWith('09')
                ? phone.slice(1)
                : phone.replace(/^\+63/, '');
            document.getElementById('staff-profile-update-error').style.display = 'none';
        }
        
        this.userMenuModal?.classList.add('active');
    }

    closeUserMenu() {
        this.userMenuModal?.classList.remove('active');
    }

    async handleLogin(e) {
        e.preventDefault();
        const emailInput = document.getElementById('login-email');
        const staffIdInput = document.getElementById('login-staff-id');
        
        const isStaff = this.staffToggle ? this.staffToggle.checked : false;

        let userData = {
            isStaff: isStaff,
            loginTime: new Date().toISOString()
        };

        if (isStaff) {
            // Staff login - use ID number
            const staffId = staffIdInput ? staffIdInput.value.trim() : "";
            
            if (!staffId) {
                this.showError("Staff ID is required for employee login.");
                return;
            }

            userData.staffId = staffId;
        } else {
            // Community member login - use email address
            const email = emailInput ? emailInput.value.trim().toLowerCase() : "";
            if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                this.showError("Please enter a valid email address.");
                return;
            }
            userData.email = email;
            userData.name = email;
        }

        // Login new: Call loginUser service and update app state with response
        try {
            userData = await loginUser(userData);

            setLoginState(true, userData);
            this.syncUI();
            this.close();
            showToast(`Welcome, ${userData.isStaff ? userData.name : 'User'}!`, 'success');
        } catch (error) {
            this.showError(error.message || "Authentication failed. Please try again");
        }
    }

    async handleSignup(e) {
        e.preventDefault();
        const errorEl = document.getElementById('signup-error');
        errorEl.style.display = 'none';
        const fullName = document.getElementById('signup-name').value.trim();
        const rawPhone = document.getElementById('signup-phone').value.trim();
        const email = document.getElementById('signup-email').value.trim().toLowerCase();

        if (!fullName || fullName.length > 120) {
            errorEl.textContent = 'Enter your name (up to 120 characters).';
            errorEl.style.display = 'block';
            return;
        }

        if (!isValidPHPhone(rawPhone)) {
            errorEl.textContent = 'Please enter a valid Philippine mobile number (e.g. 9171234567).';
            errorEl.style.display = 'block';
            return;
        }
        if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errorEl.textContent = 'Enter a valid email address.';
            errorEl.style.display = 'block';
            return;
        }

        try {
            const user = await signupGuest({
                fullName,
                phone: normalizePHPhone(rawPhone),
                email,
            });
            setLoginState(true, user);
            this.syncUI();
            this.closeSignup();
            showToast(`Welcome, ${user.name}!`, 'success');
        } catch (error) {
            errorEl.textContent = error.message || 'Unable to create your account. Please try again.';
            errorEl.style.display = 'block';
        }
    }

    async handleProfileUpdate(e) {
        e.preventDefault();
        const errorEl = document.getElementById('profile-update-error');
        errorEl.style.display = 'none';
        const fullName = document.getElementById('profile-full-name').value.trim();
        const email = document.getElementById('profile-email').value.trim();
        const rawPhone = document.getElementById('profile-phone').value.trim();

        if (!fullName || fullName.length > 120) {
            errorEl.textContent = 'Enter your name (up to 120 characters).';
            errorEl.style.display = 'block';
            return;
        }
        if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errorEl.textContent = 'Enter a valid email address.';
            errorEl.style.display = 'block';
            return;
        }
        if (!isValidPHPhone(rawPhone)) {
            errorEl.textContent = 'Please enter a valid Philippine mobile number (e.g. 9171234567).';
            errorEl.style.display = 'block';
            return;
        }

        const saveButton = document.getElementById('save-profile-btn');
        saveButton.disabled = true;
        saveButton.textContent = 'Saving...';
        try {
            const user = await updateGuestProfile({
                fullName,
                email,
                phone: normalizePHPhone(rawPhone),
            });
            setLoginState(true, user);
            this.syncUI();
            document.getElementById('user-initial').textContent =
                (user.name || user.phone || 'U')[0].toUpperCase();
            document.getElementById('profile-name').textContent = user.name || user.phone;
            if (user.phoneChanged && !user.notificationSent) {
                showToast('Profile updated, but we could not send the mobile number change email.', 'error');
            } else {
                showToast('Profile updated successfully.', 'success');
            }
        } catch (error) {
            errorEl.textContent = error.message || 'Unable to update your profile. Please try again.';
            errorEl.style.display = 'block';
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = 'Save Changes';
        }
    }

    async handleStaffProfileUpdate(e) {
        e.preventDefault();
        const errorEl = document.getElementById('staff-profile-update-error');
        errorEl.style.display = 'none';
        const rawPhone = document.getElementById('profile-staff-phone').value.trim();

        if (!isValidPHPhone(rawPhone)) {
            errorEl.textContent = 'Please enter a valid Philippine mobile number (e.g. 9171234567).';
            errorEl.style.display = 'block';
            return;
        }

        const saveButton = document.getElementById('save-profile-btn');
        saveButton.disabled = true;
        saveButton.textContent = 'Saving...';
        try {
            const user = await updateStaffProfile({
                phone: normalizePHPhone(rawPhone),
            });
            setLoginState(true, user);
            document.getElementById('profile-name').textContent = user.name || 'Staff';
            showToast('Contact number updated successfully.', 'success');
        } catch (error) {
            errorEl.textContent = error.message || 'Unable to update your profile. Please try again.';
            errorEl.style.display = 'block';
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = 'Save Contact Number';
        }
    }

    handleLogout() {
        setLoginState(false);
        this.syncUI();
        this.closeUserMenu();
        showToast('Logged out successfully.', 'info');
        setTimeout(() => location.reload(), 1000);
    }

    syncUI() {
        if (state.isLoggedIn) {
            if (this.unloggedContainer) this.unloggedContainer.style.display = 'none';
            if (this.loggedContainer) this.loggedContainer.style.display = 'block';
            
            // Show the email for community members and the name for staff
            if (this.navUserName) {
                if (state.user?.isStaff) {
                    this.navUserName.textContent = state.user.name;
                } else {
                    this.navUserName.textContent = state.user?.email
                        ? `User (${state.user.email})`
                        : 'User';
                }
            }
        } else {
            if (this.unloggedContainer) this.unloggedContainer.style.display = 'block';
            if (this.loggedContainer) this.loggedContainer.style.display = 'none';
        }
    }

    showError(msg) {
        if (this.loginError) {
            this.loginError.textContent = msg;
            this.loginError.style.display = 'block';
        }
    }
}