// Login Form
const loginForm = document.querySelector("#login-form");
if (loginForm) {
    const validator = createFormValidator('#login-form');

    validator
        .addField('#email', [
            {
                rule: 'required',
                errorMessage: 'Vui lòng nhập email!'
            },
            {
                rule: 'email',
                errorMessage: 'Email không đúng định dạng!'
            },
        ])
        .addField('#password', [
            {
                rule: 'required',
                errorMessage: 'Vui lòng nhập mật khẩu!'
            },
        ])
        .onSuccess((event) => {
            const email = event.target.email.value; //Đầy đủ ra là: event.target.elements.email.value
            const password = event.target.password.value; //Đầy đủ ra là: event.target.elements.password.value
            const rememberPassword = event.target.rememberPassword.checked;

            const dataFinal = {
                email, // email: email,
                password, // password: password,
                rememberPassword: rememberPassword
            };

            fetch(`/${pathAdmin}/account/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(dataFinal)
            })
                .then(res => res.json())
                .then(data => {
                    if (data.code == "error") {
                        notify.error(data.message);
                    }

                    if (data.code == "success") {
                        // sessionStorage.setItem("notify", JSON.stringify({
                        //     code: data.code,
                        //     message: data.message
                        // }));
                        drawNotify(data.code, data.message);
                        window.location.href = `/${pathAdmin}`;
                    }
                })
        })
}
// End Login Form 

// Register Form
const registerForm = document.querySelector("#register-form");
if (registerForm) {
    const validator = createFormValidator('#register-form');

    validator
        .addField('#fullName', [
            {
                rule: 'required',
                errorMessage: 'Vui lòng nhập họ tên!'
            },
            {
                rule: 'minLength',
                value: 5,
                errorMessage: 'Họ tên phải có ít nhất 5 ký tự!'
            },
            {
                rule: 'maxLength',
                value: 50,
                errorMessage: 'Họ tên không được vượt quá 50 ký tự!'
            },
        ])
        .addField('#email', [
            {
                rule: 'required',
                errorMessage: 'Vui lòng nhập email!'
            },
            {
                rule: 'email',
                errorMessage: 'Email không đúng định dạng!'
            },
        ])
        .addField('#password', [
            {
                rule: 'required',
                errorMessage: 'Vui lòng nhập mật khẩu!'
            },
            {
                rule: 'minLength',
                value: 8,
                errorMessage: 'Mật khẩu phải có ít nhất 8 ký tự!'
            },
            {
                rule: 'customRegexp',
                value: /[A-Z]/,
                errorMessage: 'Mật khẩu phải có ít nhất 1 ký tự viết hoa!'
            },
            {
                rule: 'customRegexp',
                value: /[a-z]/,
                errorMessage: 'Mật khẩu phải có ít nhất 1 ký tự viết thường!'
            },
            {
                rule: 'customRegexp',
                value: /\d/,
                errorMessage: 'Mật khẩu phải có ít nhất 1 chữ số!'
            },
            {
                rule: 'customRegexp',
                value: /[~!@#$%^&*]/,
                errorMessage: 'Mật khẩu phải có ít nhất 1 ký tự đặc biệt! ([~!@#$%^&*)'
            },
        ])
        .addField('#agree', [
            {
                rule: 'required',
                errorMessage: 'Bạn phải đồng ý với các điều khoản và điều kiện!'
            },
        ])
        .onSuccess((event) => {
            const fullName = event.target.fullName.value; //Đầy đủ ra là: event.target.elements.fullName.value
            const email = event.target.email.value; //Đầy đủ ra là: event.target.elements.email.value
            const password = event.target.password.value; //Đầy đủ ra là: event.target.elements.password.value

            const dataFinal = {
                fullName, // fullName: fullName,
                email, // email: email,
                password // password: password,
            };

            fetch(`/${pathAdmin}/account/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(dataFinal)
            })
                .then(res => res.json())
                .then(data => {
                    if (data.code == "error") {
                        notify.error(data.message);
                    }

                    if (data.code == "success") {
                        // sessionStorage.setItem("notify", JSON.stringify({
                        //     code: data.code,
                        //     message: data.message
                        // }));
                        drawNotify(data.code, data.message);
                        window.location.href = `/${pathAdmin}/account/register-initial`;
                    }
                })
        })
}
// End Register Form 

// Forgot Password Form
const forgotPasswordForm = document.querySelector("#forgot-password-form");
if (forgotPasswordForm) {
    const validator = createFormValidator('#forgot-password-form');

    validator
        .addField('#email', [
            {
                rule: 'required',
                errorMessage: 'Vui lòng nhập email!'
            },
            {
                rule: 'email',
                errorMessage: 'Email không đúng định dạng!'
            },
        ])
        .onSuccess((event) => {
            const email = event.target.email.value; //Đầy đủ ra là: event.target.elements.email.value

            const dataFinal = {
                email, // email: email,
            };

            fetch(`/${pathAdmin}/account/forgot-password`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(dataFinal)
            })
                .then(res => res.json())
                .then(data => {
                    if (data.code == "error") {
                        notify.error(data.message);
                    }

                    if (data.code == "success") {
                        // sessionStorage.setItem("notify", JSON.stringify({
                        //     code: data.code,
                        //     message: data.message
                        // }));
                        drawNotify(data.code, data.message);
                        window.location.href = `/${pathAdmin}/account/otp-password?email=${encodeURIComponent(email)}`;
                    }
                })
        })
}
// End Forgot Password Form 

// OTP Password Form
const otpPasswordForm = document.querySelector("#otp-password-form");
if (otpPasswordForm) {
    const validator = createFormValidator('#otp-password-form');

    validator
        .addField('#otp', [
            {
                rule: 'required',
                errorMessage: 'Vui lòng nhập mã OTP!'
            },
        ])
        .onSuccess((event) => {
            const otp = event.target.otp.value; //Đầy đủ ra là: event.target.elements.otp.value

            const urlParams = new URLSearchParams(location.search);
            const email = urlParams.get("email");

            const dataFinal = {
                email, // email: email,
                otp: otp,
            };

            fetch(`/${pathAdmin}/account/otp-password`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(dataFinal)
            })
                .then(res => res.json())
                .then(data => {
                    if (data.code == "error") {
                        notify.error(data.message);
                    }

                    if (data.code == "success") {
                        // sessionStorage.setItem("notify", JSON.stringify({
                        //     code: data.code,
                        //     message: data.message
                        // }));
                        drawNotify(data.code, data.message);
                        window.location.href = `/${pathAdmin}/account/reset-password`;
                    }
                })
        })
}
// End OTP Password Form 

// Reset Password Form
const resetPasswordForm = document.querySelector("#reset-password-form");
if (resetPasswordForm) {
    const validator = createFormValidator('#reset-password-form');

    validator
        .addField('#password', [
            {
                rule: 'required',
                errorMessage: 'Vui lòng nhập mật khẩu mới!'
            },
            {
                rule: 'minLength',
                value: 8,
                errorMessage: 'Mật khẩu phải có ít nhất 8 ký tự!'
            },
            {
                rule: 'customRegexp',
                value: /[A-Z]/,
                errorMessage: 'Mật khẩu phải có ít nhất 1 ký tự viết hoa!'
            },
            {
                rule: 'customRegexp',
                value: /[a-z]/,
                errorMessage: 'Mật khẩu phải có ít nhất 1 ký tự viết thường!'
            },
            {
                rule: 'customRegexp',
                value: /\d/,
                errorMessage: 'Mật khẩu phải có ít nhất 1 chữ số!'
            },
            {
                rule: 'customRegexp',
                value: /[~!@#$%^&*]/,
                errorMessage: 'Mật khẩu phải có ít nhất 1 ký tự đặc biệt! ([~!@#$%^&*)'
            },
        ])
        .addField('#confirmPassword', [
            {
                validator: (value, fields) => {
                    const password = fields["#password"].elem.value;
                    return password == value;
                },
                errorMessage: "Mật khẩu xác nhận không khớp!"
            }
        ])
        .onSuccess((event) => {
            const password = event.target.password.value; //Đầy đủ ra là: event.target.elements.password.value

            const dataFinal = {
                password: password,
            };

            fetch(`/${pathAdmin}/account/reset-password`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(dataFinal)
            })
                .then(res => res.json())
                .then(data => {
                    if (data.code == "error") {
                        notify.error(data.message);
                    }

                    if (data.code == "success") {
                        drawNotify(data.code, data.message);
                        window.location.href = `/${pathAdmin}`;
                    }
                })
        })
}
// End Reset Password Form 