// Template Loader - Loads navbar templates into the page
(function() {
    'use strict';
    
    // Load navbar templates
    function loadNavbarTemplates() {
        return fetch('/navbar-templates.html')
            .then(function(response) {
                if (!response.ok) {
                    throw new Error('Failed to load navbar templates');
                }
                return response.text();
            })
            .then(function(html) {
                const container = document.createElement('div');
                container.innerHTML = html;
                container.style.display = 'none';
                document.body.insertBefore(container, document.body.firstChild);
                
                // Dispatch event to signal templates are loaded
                window.dispatchEvent(new CustomEvent('navbarTemplatesLoaded'));
            })
            .catch(function(error) {
                console.error('Error loading navbar templates:', error);
                // Still dispatch event to prevent blocking
                window.dispatchEvent(new CustomEvent('navbarTemplatesLoaded'));
            });
    }
    
    // Load templates before initializing navbar
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', loadNavbarTemplates);
    } else {
        loadNavbarTemplates();
    }
})();
