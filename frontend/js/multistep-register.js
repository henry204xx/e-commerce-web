// Modern Multistep Registration with Real-time Validation
let currentStep = 1;
let totalSteps = 3;
let quillEditor = null;
let selectedRole = 'BUYER';
let emailValidationRequestId = 0;
let registerToastTimer = null;
let registerToastElements = null;

const formData = {
    email: '',
    name: '',
    address: '',
    role: 'BUYER',
    password: '',
    confirm_password: '',
    store_name: '',
    store_description: '',
    store_logo: null
};

const validationState = {
    email: false,
    name: false,
    address: false,
    password: false,
    confirm_password: false,
    store_name: false,
    store_description: false,
    store_logo: false
};

const stepConfig = {
    1: {
        title: 'Daftar Sekarang',
        subtitle: 'Masukkan email untuk memulai',
        indicator: 'Langkah 1 dari 3',
        fields: ['email']
    },
    2: {
        title: 'Informasi Pribadi',
        subtitle: 'Lengkapi data diri Anda',
        indicator: 'Langkah 2 dari 3',
        fields: ['name', 'address']
    },
    3: {
        title: 'Keamanan Akun',
        subtitle: 'Buat kata sandi yang kuat',
        indicator: 'Langkah 3 dari 3',
        fields: ['password', 'confirm_password']
    },
    4: {
        title: 'Informasi Toko',
        subtitle: 'Ceritakan tentang toko Anda',
        indicator: 'Langkah 4 dari 4',
        fields: ['store_name', 'store_description', 'store_logo']
    }
};

document.addEventListener('DOMContentLoaded', function() {
    initMultistepRegister();
});

function initMultistepRegister() {
    console.log('Initializing modern multistep registration...');
    setupEmailValidation();
    setupNameValidation();
    setupAddressValidation();
    setupRoleSelection();
    setupPasswordValidation();
    setupConfirmPasswordValidation();
    setupStoreValidation();
    setupQuillEditor();
    setupFileUpload();
    setupPasswordToggle();
    setupNavigationButtons();
    setupFormSubmit();
    updateButtonState();
    console.log('Registration initialized');
}

function setupEmailValidation() {
    const emailInput = document.getElementById('email');
    const errorDiv = document.getElementById('email-error');
    const successDiv = document.getElementById('email-success');

    if (!emailInput) return;

    let validationTimeout;

    emailInput.addEventListener('input', function() {
        clearTimeout(validationTimeout);
        const email = this.value.trim();

        validationState.email = false;
        formData.email = '';
        updateButtonState();

        if (email === '') {
            hideFieldValidation(emailInput, errorDiv, successDiv);
            return;
        }

        validationTimeout = setTimeout(() => {
            validateEmail(email, emailInput, errorDiv, successDiv);
        }, 500);
    });

    emailInput.addEventListener('blur', function() {
        const email = this.value.trim();
        if (email !== '') {
            clearTimeout(validationTimeout);
            validateEmail(email, emailInput, errorDiv, successDiv);
        } else {
            validationState.email = false;
            formData.email = '';
            updateButtonState();
        }
    });
}

function validateEmail(email, input, errorDiv, successDiv) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
        showFieldError(input, errorDiv, successDiv, 'Format email tidak valid');
        validationState.email = false;
        updateButtonState();
        return;
    }

    const requestId = ++emailValidationRequestId;
    validationState.email = false;
    showFieldSuccess(input, errorDiv, successDiv, 'Memeriksa ketersediaan email...');
    updateButtonState();

    // Normalize email to lowercase before checking
    const normalizedEmail = email.trim().toLowerCase();

    console.log('Checking email availability:', normalizedEmail);

    AjaxUtils.get(API_BASE_URL + '/auth/check-email?email=' + encodeURIComponent(normalizedEmail), {
        credentials: true
    })
    .then(function(response) {
        if (requestId !== emailValidationRequestId) {
            console.log('Stale request, ignoring');
            return;
        }

        console.log('Email check response:', response);

        if (response.data && response.data.success && response.data.data) {
            const isAvailable = response.data.data.available === true;

            if (isAvailable) {
                showFieldSuccess(input, errorDiv, successDiv, 'Email tersedia');
                formData.email = normalizedEmail;
                validationState.email = true;
                console.log('Email validation SUCCESS: available');
            } else {
                showFieldError(input, errorDiv, successDiv, 'Email sudah terdaftar. Gunakan email lain.');
                formData.email = '';
                validationState.email = false;
                console.log('Email validation FAILED: not available');

                // Force user back to step 1 if they somehow got past it
                if (currentStep !== 1) {
                    currentStep = 1;
                    updateStepDisplay();
                }
            }
        } else {
            console.error('Unexpected response format:', response);
            showFieldError(input, errorDiv, successDiv, 'Tidak dapat memeriksa email saat ini.');
            formData.email = '';
            validationState.email = false;
        }

        console.log('validationState.email:', validationState.email);
        updateButtonState();
    })
    .catch(function(error) {
        if (requestId !== emailValidationRequestId) {
            console.log('Stale request error, ignoring');
            return;
        }
        console.error('Email validation error:', error);
        const message = getErrorMessage(error, 'Tidak dapat memeriksa email saat ini.');
        showFieldError(input, errorDiv, successDiv, message);
        formData.email = '';
        validationState.email = false;
        if (currentStep !== 1) {
            currentStep = 1;
            updateStepDisplay();
        }
        updateButtonState();
    });
}

function setupNameValidation() {
    const nameInput = document.getElementById('name');
    const errorDiv = document.getElementById('name-error');
    const successDiv = document.getElementById('name-success');

    if (!nameInput) return;

    nameInput.addEventListener('input', function() {
        const name = this.value.trim();
        const rawLength = this.value.length; // Length before trim
        const maxLength = parseInt(this.getAttribute('maxlength')) || 255;

        // Check if approaching or at max length
        if (rawLength >= maxLength) {
            showFieldError(nameInput, errorDiv, successDiv, `Maksimal ${maxLength} karakter tercapai`);
            validationState.name = false;
            updateButtonState();
            return;
        }

        if (name === '') {
            hideFieldValidation(nameInput, errorDiv, successDiv);
            validationState.name = false;
            updateButtonState();
            return;
        }

        if (name.length < 3) {
            showFieldError(nameInput, errorDiv, successDiv, 'Nama minimal 3 karakter');
            validationState.name = false;
        } else if (rawLength > maxLength - 20) {
            // Show warning when approaching limit
            showFieldSuccess(nameInput, errorDiv, successDiv, `${maxLength - rawLength} karakter tersisa`);
            validationState.name = true;
            formData.name = name;
        } else {
            showFieldSuccess(nameInput, errorDiv, successDiv, '');
            validationState.name = true;
            formData.name = name;
        }
        updateButtonState();
    });
}

function setupAddressValidation() {
    const addressInput = document.getElementById('address');
    const errorDiv = document.getElementById('address-error');
    const successDiv = document.getElementById('address-success');

    if (!addressInput) return;

    addressInput.addEventListener('input', function() {
        const address = this.value.trim();

        if (address === '') {
            hideFieldValidation(addressInput, errorDiv, successDiv);
            validationState.address = false;
            updateButtonState();
            return;
        }

        if (address.length < 10) {
            showFieldError(addressInput, errorDiv, successDiv, 'Alamat minimal 10 karakter');
            validationState.address = false;
        } else {
            showFieldSuccess(addressInput, errorDiv, successDiv, '');
            validationState.address = true;
            formData.address = address;
        }
        updateButtonState();
    });
}

function setupRoleSelection() {
    const roleOptions = document.querySelectorAll('.role-option');
    const roleInputs = document.querySelectorAll('input[name="role"]');

    roleOptions.forEach(option => {
        option.addEventListener('click', function() {
            const radio = this.querySelector('input[type="radio"]');
            if (radio) {
                radio.checked = true;
                selectedRole = radio.value;
                formData.role = selectedRole;
                updateTotalSteps();
            }
        });
    });

    roleInputs.forEach(input => {
        input.addEventListener('change', function() {
            selectedRole = this.value;
            formData.role = selectedRole;
            updateTotalSteps();
        });
    });
}

function updateTotalSteps() {
    if (selectedRole === 'SELLER') {
        totalSteps = 4;
        stepConfig[3].indicator = 'Langkah 3 dari 4';
    } else {
        totalSteps = 3;
        stepConfig[3].indicator = 'Langkah 3 dari 3';
    }
}

function setupPasswordValidation() {
    const passwordInput = document.getElementById('password');
    const errorDiv = document.getElementById('password-error');

    if (!passwordInput) return;

    passwordInput.addEventListener('input', function() {
        const password = this.value;
        validatePasswordRequirements(password);

        const confirmInput = document.getElementById('confirm_password');
        if (confirmInput && confirmInput.value) {
            validateConfirmPassword();
        }
    });
}

function validatePasswordRequirements(password) {
    const requirements = {
        length: password.length >= 8,
        upper: /[A-Z]/.test(password),
        lower: /[a-z]/.test(password),
        number: /\d/.test(password),
        special: /[@$!%*?&#]/.test(password)
    };

    updateRequirement('req-length', requirements.length);
    updateRequirement('req-upper', requirements.upper);
    updateRequirement('req-lower', requirements.lower);
    updateRequirement('req-number', requirements.number);
    updateRequirement('req-special', requirements.special);

    const allValid = Object.values(requirements).every(val => val === true);
    validationState.password = allValid;

    if (allValid) {
        formData.password = password;
    }

    updateButtonState();
    return allValid;
}

function updateRequirement(id, isValid) {
    const element = document.getElementById(id);
    if (!element) return;

    if (isValid) {
        element.classList.add('valid');
    } else {
        element.classList.remove('valid');
    }
}

function setupConfirmPasswordValidation() {
    const confirmInput = document.getElementById('confirm_password');
    const errorDiv = document.getElementById('confirm-password-error');
    const successDiv = document.getElementById('confirm-password-success');

    if (!confirmInput) return;

    confirmInput.addEventListener('input', function() {
        validateConfirmPassword();
    });
}

function validateConfirmPassword() {
    const password = document.getElementById('password').value;
    const confirmInput = document.getElementById('confirm_password');
    const confirm = confirmInput.value;
    const errorDiv = document.getElementById('confirm-password-error');
    const successDiv = document.getElementById('confirm-password-success');

    if (confirm === '') {
        hideFieldValidation(confirmInput, errorDiv, successDiv);
        validationState.confirm_password = false;
        updateButtonState();
        return;
    }

    if (confirm !== password) {
        showFieldError(confirmInput, errorDiv, successDiv, 'Kata sandi tidak cocok');
        validationState.confirm_password = false;
    } else {
        showFieldSuccess(confirmInput, errorDiv, successDiv, 'Kata sandi cocok');
        validationState.confirm_password = true;
        formData.confirm_password = confirm;
    }
    updateButtonState();
}

function setupStoreValidation() {
    const storeNameInput = document.getElementById('store_name');
    const errorDiv = document.getElementById('store-name-error');
    const successDiv = document.getElementById('store-name-success');

    if (!storeNameInput) return;

    storeNameInput.addEventListener('input', function() {
        const storeName = this.value.trim();

        if (storeName === '') {
            hideFieldValidation(storeNameInput, errorDiv, successDiv);
            validationState.store_name = false;
            updateButtonState();
            return;
        }

        if (storeName.length < 3) {
            showFieldError(storeNameInput, errorDiv, successDiv, 'Nama toko minimal 3 karakter');
            validationState.store_name = false;
        } else if (storeName.length > 100) {
            showFieldError(storeNameInput, errorDiv, successDiv, 'Nama toko maksimal 100 karakter');
            validationState.store_name = false;
        } else {
            showFieldSuccess(storeNameInput, errorDiv, successDiv, '');
            validationState.store_name = true;
            formData.store_name = storeName;
        }
        updateButtonState();
    });
}

function setupQuillEditor() {
    const editorElement = document.getElementById('quill-editor');
    if (!editorElement) return;

    quillEditor = new Quill('#quill-editor', {
        theme: 'snow',
        modules: {
            toolbar: [
                ['bold', 'italic', 'underline'],
                [{ 'list': 'ordered'}, { 'list': 'bullet' }],
                ['link'],
                ['clean']
            ]
        },
        placeholder: 'Ceritakan tentang toko Anda...'
    });

    quillEditor.on('text-change', function() {
        const text = quillEditor.getText().trim();
        const html = quillEditor.root.innerHTML;
        const errorDiv = document.getElementById('store-description-error');

        if (text.length === 0) {
            validationState.store_description = false;
            if (errorDiv) {
                errorDiv.textContent = '';
                errorDiv.classList.remove('show');
            }
        } else if (text.length < 20) {
            validationState.store_description = false;
            if (errorDiv) {
                errorDiv.textContent = 'Deskripsi minimal 20 karakter';
                errorDiv.classList.add('show');
            }
        } else if (text.length > 1000) {
            validationState.store_description = false;
            if (errorDiv) {
                errorDiv.textContent = 'Deskripsi maksimal 1000 karakter';
                errorDiv.classList.add('show');
            }
        } else {
            validationState.store_description = true;
            formData.store_description = html;
            if (errorDiv) {
                errorDiv.textContent = '';
                errorDiv.classList.remove('show');
            }
        }
        updateButtonState();
    });
}

function setupFileUpload() {
    const fileInput = document.getElementById('store_logo');
    const fileNameDisplay = document.getElementById('fileName');
    const errorDiv = document.getElementById('store-logo-error');
    const uploadArea = document.getElementById('fileUploadArea');
    const allowedExtensions = ['jpg', 'jpeg', 'png', 'webp'];

    if (!fileInput) return;

    uploadArea.addEventListener('dragover', function(e) {
        e.preventDefault();
        this.classList.add('drag-over');
    });

    uploadArea.addEventListener('dragleave', function() {
        this.classList.remove('drag-over');
    });

    uploadArea.addEventListener('drop', function(e) {
        e.preventDefault();
        this.classList.remove('drag-over');
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            fileInput.files = files;
            handleFileSelect(files[0]);
        } else {
            validationState.store_logo = false;
            updateButtonState();
        }
    });

    fileInput.addEventListener('change', function() {
        if (this.files && this.files[0]) {
            handleFileSelect(this.files[0]);
        } else {
            fileNameDisplay.textContent = '';
            formData.store_logo = null;
            validationState.store_logo = false;
            if (errorDiv) {
                errorDiv.textContent = 'Logo toko wajib diunggah';
                errorDiv.classList.add('show');
            }
            updateButtonState();
        }
    });

    function handleFileSelect(file) {
        const maxSize = 2 * 1024 * 1024; // 2MB
        const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
        const extension = file.name.split('.').pop().toLowerCase();

        if (file.size > maxSize) {
            showFileError('Ukuran file maksimal 2MB');
            fileInput.value = '';
            fileNameDisplay.textContent = '';
            formData.store_logo = null;
            validationState.store_logo = false;
            updateButtonState();
            return;
        }

        if (!allowedTypes.includes(file.type)) {
            showFileError('Format file harus JPG, PNG, atau WEBP');
            fileInput.value = '';
            fileNameDisplay.textContent = '';
            formData.store_logo = null;
            validationState.store_logo = false;
            updateButtonState();
            return;
        }

        if (!allowedExtensions.includes(extension)) {
            showFileError('Ekstensi file harus JPG, JPEG, PNG, atau WEBP');
            fileInput.value = '';
            fileNameDisplay.textContent = '';
            formData.store_logo = null;
            validationState.store_logo = false;
            updateButtonState();
            return;
        }

        fileNameDisplay.textContent = file.name;
        formData.store_logo = file;
        validationState.store_logo = true;
        if (errorDiv) {
            errorDiv.textContent = '';
            errorDiv.classList.remove('show');
        }
        updateButtonState();
    }

    function showFileError(message) {
        if (errorDiv) {
            errorDiv.textContent = message;
            errorDiv.classList.add('show');
        }
    }
}

function setupPasswordToggle() {
    const toggleButtons = document.querySelectorAll('.toggle-password');

    toggleButtons.forEach(button => {
        button.addEventListener('click', function(e) {
            e.preventDefault();
            const wrapper = this.closest('.password-input-wrapper');
            const input = wrapper.querySelector('input');
            const eyeOpen = this.querySelector('.eye-open');
            const eyeClosed = this.querySelector('.eye-closed');

            if (input.type === 'password') {
                input.type = 'text';
                if (eyeOpen) eyeOpen.classList.add('hidden');
                if (eyeClosed) eyeClosed.classList.remove('hidden');
            } else {
                input.type = 'password';
                if (eyeOpen) eyeOpen.classList.remove('hidden');
                if (eyeClosed) eyeClosed.classList.add('hidden');
            }
        });
    });
}

// Field Validation UI Helpers
function showFieldError(input, errorDiv, successDiv, message) {
    input.classList.remove('success');
    input.classList.add('error');

    if (errorDiv) {
        errorDiv.textContent = message;
        errorDiv.classList.add('show');
    }

    if (successDiv) {
        successDiv.textContent = '';
        successDiv.classList.remove('show');
    }
}

function showFieldSuccess(input, errorDiv, successDiv, message) {
    input.classList.remove('error');
    input.classList.add('success');

    if (errorDiv) {
        errorDiv.textContent = '';
        errorDiv.classList.remove('show');
    }

    if (successDiv && message) {
        successDiv.textContent = message;
        successDiv.classList.add('show');
    }
}

function hideFieldValidation(input, errorDiv, successDiv) {
    input.classList.remove('error', 'success');

    if (errorDiv) {
        errorDiv.textContent = '';
        errorDiv.classList.remove('show');
    }

    if (successDiv) {
        successDiv.textContent = '';
        successDiv.classList.remove('show');
    }
}

// Navigation
function setupNavigationButtons() {
    const nextBtn = document.getElementById('nextBtn');
    const backBtn = document.getElementById('backBtn');

    if (nextBtn) {
        nextBtn.addEventListener('click', nextStep);
    }

    if (backBtn) {
        backBtn.addEventListener('click', prevStep);
    }
}

function nextStep() {
    console.log('nextStep called, currentStep:', currentStep, 'isValid:', isCurrentStepValid());
    console.log('validationState:', validationState);

    if (!isCurrentStepValid()) {
        console.log('Current step is NOT valid, blocking navigation');
        return;
    }

    // Extra validation for email step
    if (currentStep === 1) {
        if (!validationState.email) {
            console.log('Email validation failed, blocking step 1 navigation');
            const emailInput = document.getElementById('email');
            const errorDiv = document.getElementById('email-error');
            const successDiv = document.getElementById('email-success');
            showFieldError(emailInput, errorDiv, successDiv, 'Email tidak valid atau sudah terdaftar');
            return;
        }

        if (!formData.email || formData.email === '') {
            console.log('Email formData empty, blocking step 1 navigation');
            const emailInput = document.getElementById('email');
            const errorDiv = document.getElementById('email-error');
            const successDiv = document.getElementById('email-success');
            showFieldError(emailInput, errorDiv, successDiv, 'Email harus diisi');
            return;
        }
    }

    if (currentStep < totalSteps) {
        currentStep++;
        updateStepDisplay();
        updateButtonState();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        console.log('Navigated to step:', currentStep);
    }
}

function prevStep() {
    if (currentStep > 1) {
        currentStep--;
        updateStepDisplay();
        updateButtonState();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

function updateStepDisplay() {
    // Hide all steps
    document.querySelectorAll('.form-step').forEach(step => {
        step.classList.remove('active');
    });

    // Show current step
    const currentStepElement = document.getElementById(`step-${currentStep}`);
    if (currentStepElement) {
        currentStepElement.classList.add('active');
    }

    // Update header
    const config = stepConfig[currentStep];
    if (config) {
        const titleElement = document.getElementById('formTitle');
        const subtitleElement = document.getElementById('formSubtitle');
        const indicatorElement = document.getElementById('stepIndicator');

        if (titleElement) titleElement.textContent = config.title;
        if (subtitleElement) subtitleElement.textContent = config.subtitle;
        if (indicatorElement) indicatorElement.textContent = config.indicator;
    }

    // Update progress bar
    const progressFill = document.getElementById('progressFill');
    if (progressFill) {
        progressFill.setAttribute('data-step', currentStep);
    }

    // Update back button visibility
    const backBtn = document.getElementById('backBtn');
    if (backBtn) {
        if (currentStep === 1) {
            backBtn.classList.add('hidden');
        } else {
            backBtn.classList.remove('hidden');
        }
    }

    // Update next/submit button
    const nextBtn = document.getElementById('nextBtn');
    const submitBtn = document.getElementById('submitBtn');

    if (currentStep === totalSteps) {
        if (nextBtn) nextBtn.classList.add('hidden');
        if (submitBtn) submitBtn.classList.remove('hidden');
    } else {
        if (nextBtn) nextBtn.classList.remove('hidden');
        if (submitBtn) submitBtn.classList.add('hidden');
    }
}

function isCurrentStepValid() {
    const config = stepConfig[currentStep];
    if (!config || !config.fields) return true;

    return config.fields.every(field => validationState[field] === true);
}

function updateButtonState() {
    const nextBtn = document.getElementById('nextBtn');
    const submitBtn = document.getElementById('submitBtn');

    const isValid = isCurrentStepValid();

    if (nextBtn) {
        nextBtn.disabled = !isValid;
    }

    if (submitBtn) {
        submitBtn.disabled = !isValid;
    }
}

// Form Submit
function setupFormSubmit() {
    const form = document.getElementById('registerForm');
    const submitBtn = document.getElementById('submitBtn');

    if (form) {
        form.addEventListener('submit', async function(e) {
            e.preventDefault();

            if (!isCurrentStepValid()) {
                return;
            }

            if (formData.role === 'SELLER') {
                if (formData.store_name && formData.store_name.length > 100) {
                    const nameError = document.getElementById('store-name-error');
                    if (nameError) {
                        nameError.textContent = 'Nama toko maksimal 100 karakter';
                        nameError.classList.add('show');
                    }
                    validationState.store_name = false;
                    updateButtonState();
                    return;
                }

                if (!formData.store_logo) {
                    const errorDiv = document.getElementById('store-logo-error');
                    if (errorDiv) {
                        errorDiv.textContent = 'Logo toko wajib diunggah untuk pendaftaran seller';
                        errorDiv.classList.add('show');
                    }
                    validationState.store_logo = false;
                    updateButtonState();
                    return;
                }

                const descriptionText = quillEditor ? quillEditor.getText().trim() : '';

                if (!formData.store_description || descriptionText.length === 0) {
                    const errorDiv = document.getElementById('store-description-error');
                    if (errorDiv) {
                        errorDiv.textContent = 'Deskripsi toko tidak boleh kosong';
                        errorDiv.classList.add('show');
                    }
                    return;
                }

                if (descriptionText.length > 1000) {
                    const errorDiv = document.getElementById('store-description-error');
                    if (errorDiv) {
                        errorDiv.textContent = 'Deskripsi maksimal 1000 karakter';
                        errorDiv.classList.add('show');
                    }
                    validationState.store_description = false;
                    updateButtonState();
                    return;
                }
            }

            setLoading(submitBtn, true);

            const submitData = new FormData();
            submitData.append('email', formData.email);
            submitData.append('name', formData.name);
            submitData.append('address', formData.address);
            submitData.append('role', formData.role);
            submitData.append('password', formData.password);
            submitData.append('confirm_password', formData.confirm_password);

            if (formData.role === 'SELLER') {
                submitData.append('store_name', formData.store_name);

                // Get the latest content from Quill editor
                const storeDescription = quillEditor ? quillEditor.root.innerHTML : formData.store_description;
                submitData.append('store_description', storeDescription);

                if (formData.store_logo) {
                    submitData.append('store_logo', formData.store_logo);
                } else {
                    // This should not happen due to validation, but just in case
                    const errorDiv = document.getElementById('store-logo-error');
                    if (errorDiv) {
                        errorDiv.textContent = 'Logo toko wajib diunggah untuk pendaftaran seller';
                        errorDiv.classList.add('show');
                    }
                    setLoading(submitBtn, false);
                    return;
                }
            }

            try {
                const response = await AjaxUtils.post(API_BASE_URL + '/auth/register', submitData, {
                    credentials: true
                });

                if (response.data.success) {
                    const userRole = response.data.data && response.data.data.user ? response.data.data.user.role : 'BUYER';
                    const destination = userRole === 'SELLER' ? '/seller-dashboard' : '/';
                    window.location.href = destination;
                } else {
                    const errorMessage = (response.data && response.data.message) || 'Registrasi gagal. Silakan coba lagi.';
                    showGlobalError(errorMessage);
                    setLoading(submitBtn, false);
                }
            } catch (error) {
                const friendlyMessage = getErrorMessage(error, 'Terjadi kesalahan jaringan. Periksa koneksi Anda.');
                showGlobalError(friendlyMessage);

                if (error && typeof error === 'object' && error.status === 422) {
                    const serverMessage = (error.data && error.data.message) ? String(error.data.message) : '';
                    if (serverMessage.toLowerCase().includes('email')) {
                        const emailInput = document.getElementById('email');
                        const emailError = document.getElementById('email-error');
                        const emailSuccess = document.getElementById('email-success');

                        if (emailInput) {
                            showFieldError(emailInput, emailError, emailSuccess, 'Email sudah terdaftar. Gunakan email lain.');
                            validationState.email = false;
                            updateButtonState();
                            emailInput.focus();
                        }
                    }
                }

                console.error('Registration error:', error);
                
                // Check if  parsing error or network error
                if (error.message && error.message.includes('parse')) {
                    showGlobalError('Terjadi kesalahan pada server. Silakan coba lagi atau hubungi administrator.');
                } else if (error.data && error.data.message) {
                    showGlobalError(error.data.message);
                } else {
                    showGlobalError('Terjadi kesalahan jaringan. Periksa koneksi Anda.');
                }
                setLoading(submitBtn, false);
            }
        });
    }
}

function setLoading(button, isLoading) {
    if (!button) return;

    if (isLoading) {
        button.disabled = true;
        button.dataset.originalText = button.querySelector('span').textContent;
        button.querySelector('span').textContent = 'Memproses...';
    } else {
        button.disabled = false;
        button.querySelector('span').textContent = button.dataset.originalText;
    }
}

function showGlobalError(message) {
    displayToast(message, 'error');
}

function getErrorMessage(error, fallbackMessage) {
    if (!error) {
        return fallbackMessage;
    }
    if (typeof error === 'string') {
        return error;
    }
    if (error.status === 403) {
        return 'Anda sudah login. Silakan logout terlebih dahulu untuk mendaftar akun baru.';
    }
    if (error.data && error.data.message) {
        return error.data.message;
    }
    if (error.message) {
        return error.message;
    }
    return fallbackMessage;
}

function displayToast(message, type = 'error') {
    if (window.AppToast && typeof window.AppToast.show === 'function') {
        window.AppToast.show(message, type);
        return;
    }

    if (!registerToastElements) {
        const container = document.createElement('div');
        container.className = 'app-toast';
        container.setAttribute('role', 'alert');

        const messageEl = document.createElement('span');
        messageEl.className = 'app-toast__message';
        container.appendChild(messageEl);

        document.body.appendChild(container);
        registerToastElements = { container, messageEl };
    }

    const { container, messageEl } = registerToastElements;
    container.classList.remove('app-toast--error', 'app-toast--success');
    container.classList.add(type === 'success' ? 'app-toast--success' : 'app-toast--error');
    messageEl.textContent = message;
    container.classList.add('app-toast--visible');

    if (registerToastTimer) {
        clearTimeout(registerToastTimer);
    }
    registerToastTimer = setTimeout(() => {
        container.classList.remove('app-toast--visible');
        registerToastTimer = null;
    }, 3500);
}
