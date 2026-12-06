// TinyMCE
const initTinyMCE = (id) => {
    if (!window.tinymce) return;
    window.tinymce.init({
        selector: id || '[textarea-mce]',
        plugins: 'charmap link image',
        toolbar: `undo redo | styles | bold italic | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | link image | print preview media fullscreen | forecolor backcolor emoticons | charmap | help`,
        images_upload_url: `/${pathAdmin}/upload/image`
    });
}

initTinyMCE();
// End TinyMCE 

const adminEditorContent = id => window.tinymce?.get(id)?.getContent() ?? document.getElementById(id)?.value ?? "";
