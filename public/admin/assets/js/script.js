// Menu Mobi
const buttonMenuMobile = document.querySelector(".header .inner-button-menu");
if (buttonMenuMobile) {
  const sider = document.querySelector(".sider");
  const siderOverlay = document.querySelector(".sider-overlay");

  function toggleNavigation(open) {
    sider.classList.toggle("active", open);
    siderOverlay.classList.toggle("active", open);
    buttonMenuMobile.setAttribute("aria-expanded", String(open));
    if (open) sider.querySelector("a")?.focus();
    else buttonMenuMobile.focus();
  }
  buttonMenuMobile.addEventListener("click", () => toggleNavigation(!sider.classList.contains("active")));
  siderOverlay.addEventListener("click", () => toggleNavigation(false));
  sider.addEventListener("keydown", event => {
    if (event.key === "Escape" && sider.classList.contains("active")) toggleNavigation(false);
  });
}
// End Menu Mobile

// Schedule Section 8
const scheduleSection8 = document.querySelector(".section-8 .inner-schedule");
if (scheduleSection8) {
  const buttonCreate = scheduleSection8.querySelector(".inner-schedule-create");
  const listItem = scheduleSection8.querySelector(".inner-schedule-list");

  buttonCreate.addEventListener("click", () => {
    const firstItem = listItem.querySelector(".inner-schedule-item");
    const cloneItem = firstItem.cloneNode(true);
    cloneItem.querySelector(".inner-schedule-head input").value = "";

    const innerBody = cloneItem.querySelector(".inner-schedule-body");
    const id = `mce_${Date.now()}`;
    innerBody.innerHTML = `<textarea id="${id}"></textarea>`;

    listItem.appendChild(cloneItem);

    initTinyMCE(`#${id}`);
  })

  listItem.addEventListener("click", (event) => {
    // Đóng mở Item
    if (event.target.closest(".inner-more")) {
      const parentItem = event.target.closest(".inner-schedule-item");
      if (parentItem) {
        parentItem.classList.toggle("hidden");
      }
    }

    // Xoá Item
    if (event.target.closest(".inner-remove")) {
      const parentItem = event.target.closest(".inner-schedule-item");
      const totalItem = listItem.querySelectorAll(".inner-schedule-item").length;
      if (parentItem && totalItem > 1) {
        parentItem.remove();
      }
    }
  })

  // Sắp xếp
  new Sortable(listItem, {
    handle: '.inner-move', // handle's class
    animation: 150,
    onStart: (event) => {
      const textarea = event.item.querySelector(".inner-schedule-body textarea");
      const id = textarea.id;
      window.tinymce?.get(id)?.remove();
    },
    onEnd: (event) => {
      const textarea = event.item.querySelector(".inner-schedule-body textarea");
      const id = textarea.id;
      initTinyMCE(`#${id}`);
    },
  })
}
// End Schedule Section 8

// Filepond Image
const listFilepondImage = document.querySelectorAll("[filepond-image]");
const filePond = {};
if (listFilepondImage.length > 0) {
  FilePond.registerPlugin(FilePondPluginImagePreview);
  FilePond.registerPlugin(FilePondPluginFileValidateType);

  listFilepondImage.forEach((filepondImage) => {
    let files = null;
    const elementImageDefault = filepondImage.closest("[image-default]");
    if (elementImageDefault) {
      const imageDefault = elementImageDefault.getAttribute("image-default");
      if (imageDefault) {
        files = [
          {
            source: imageDefault
          }
        ]
      }
    }

    filePond[filepondImage.name] = FilePond.create(filepondImage, {
      labelIdle: "+",
      acceptedFileTypes: ['image/*'],
      files: files
    });
  })
}
// End Filepond Image

// Filepond Image Multi
const listFilepondImageMulti = document.querySelectorAll("[filepond-image-multi]");
const filePondMulti = {};
if (listFilepondImageMulti.length > 0) {
  FilePond.registerPlugin(FilePondPluginImagePreview);
  FilePond.registerPlugin(FilePondPluginFileValidateType);

  listFilepondImageMulti.forEach((filepondImage) => {
    let files = null;
    const elementListImageDefault = filepondImage.closest("[list-image-default]");
    if (elementListImageDefault) {
      let listImageDefault = elementListImageDefault.getAttribute("list-image-default");
      if (listImageDefault) {
        listImageDefault = JSON.parse(listImageDefault);
        files = [];
        listImageDefault.forEach(image => {
          files.push({
            source: image
          });
        })
      }
    }

    filePondMulti[filepondImage.name] = FilePond.create(filepondImage, {
      labelIdle: "+",
      acceptedFileTypes: ['image/*'],
      files: files
    });
  })
}
// End Filepond Image Multi

// Revenue Chart 
const drawRevenueChart = (currentDate) => {
  // Lấy tháng/năm hiện tại 
  const currentMonth = currentDate.getMonth() + 1;
  const currentYear = currentDate.getFullYear();

  // Lấy tháng/năm trước 
  const prevDate = new Date(currentYear, currentDate.getMonth() - 1, 1); // prev (previous)
  const prevMonth = prevDate.getMonth() + 1;
  const prevYear = prevDate.getFullYear();

  // Lấy ra số ngày nhiều nhất 
  const totalDayCurrentMonth = new Date(currentYear, currentMonth, 0).getDate();
  const totalDayPrevMonth = new Date(prevYear, prevMonth, 0).getDate();
  const totalDayMax = totalDayCurrentMonth > totalDayPrevMonth ? totalDayCurrentMonth : totalDayPrevMonth;
  const arrayDay = [];

  for (let i = 1; i <= totalDayMax; i++) {
    arrayDay.push(i);
  }

  const dataFinal = {
    currentMonth: currentMonth,
    currentYear: currentYear,
    prevMonth: prevMonth,
    prevYear: prevYear,
    arrayDay: arrayDay
  };

  fetch(`/${pathAdmin}/dashboard/revenue-chart`, {
    method: "Post",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(dataFinal)
  })
    .then(res => res.json())
    .then(data => {
      const innerChart = document.querySelector(".section-2 .inner-chart");
      innerChart.innerHTML = `<canvas></canvas>`;
      const canvas = innerChart.querySelector("canvas");
      new Chart(canvas, {
        type: 'line',
        data: {
          labels: arrayDay,
          datasets: [
            {
              label: `Tháng ${prevMonth}/${prevYear}`,
              data: data.dataPrevMonth,
              borderColor: "#FE6383",
              borderWidth: 1.5
            },
            {
              label: `Tháng ${currentMonth}/${currentYear}`,
              data: data.dataCurrentMonth,
              borderColor: "#36A1EA",
              borderWidth: 1.5
            }
          ]
        },
        options: {
          maintainAspectRatio: false
        }
      });
    })
}

const revenueChart = document.querySelector("#revenue-chart");
if (revenueChart) {
  const now = new Date();
  const inputChangeMonth = document.querySelector("[input-change-month]");
  inputChangeMonth.value = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  drawRevenueChart(now);
  inputChangeMonth.addEventListener("change", () => {
    if (inputChangeMonth.value) drawRevenueChart(new Date(inputChangeMonth.value + "-01T12:00:00"));
  });
}
// End Revenue Chart 

// Category Create Form
const categoryCreateForm = document.querySelector("#category-create-form");
if (categoryCreateForm) {
  const validator = new JustValidate('#category-create-form');

  validator
    .addField('#name', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập tên danh mục!'
      },
    ])
    .onSuccess((event) => {
      const name = event.target.name.value; //Đầy đủ ra là: event.target.elements.name.value
      const parent = event.target.parent.value;
      const position = event.target.position.value;
      const status = event.target.status.value;
      const avatar = filePond.avatar.getFile()?.file;
      const description = adminEditorContent("description");

      // Tạo FormData 
      const formData = new FormData();
      formData.append("name", name);
      formData.append("parent", parent);
      formData.append("position", position);
      formData.append("status", status);
      formData.append("avatar", avatar);
      formData.append("description", description);

      fetch(`/${pathAdmin}/category/create`, {
        method: "POST",
        body: formData
      })
        .then(res => res.json())
        .then(data => {
          if (data.code == "error") {
            notify.error(data.message);
          }

          if (data.code == "success") {
            drawNotify(data.code, data.message);
            window.location.reload();
          }
        })
    })
}
// End Category Create Form

// Category Edit Form
const categoryEditForm = document.querySelector("#category-edit-form");
if (categoryEditForm) {
  const validator = new JustValidate('#category-edit-form');

  validator
    .addField('#name', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập tên danh mục!'
      },
    ])
    .onSuccess((event) => {
      const id = event.target.id.value; //Đầy đủ ra là: event.target.elements.id.value
      const name = event.target.name.value; //Đầy đủ ra là: event.target.elements.name.value
      const parent = event.target.parent.value;
      const position = event.target.position.value;
      const status = event.target.status.value;
      let avatar = filePond.avatar.getFile()?.file;
      if (avatar) {
        const elementImageDefault = event.target.avatar.closest("[image-default]");
        const imageDefault = elementImageDefault.getAttribute("image-default");
        if (imageDefault.includes(avatar.name)) {
          avatar = null;
        }
      }
      const description = adminEditorContent("description");

      // Tạo FormData 
      const formData = new FormData();
      formData.append("name", name);
      formData.append("parent", parent);
      formData.append("position", position);
      formData.append("status", status);
      formData.append("avatar", avatar);
      formData.append("description", description);

      fetch(`/${pathAdmin}/category/edit/${id}`, {
        method: "PATCH",
        body: formData
      })
        .then(res => res.json())
        .then(data => {
          if (data.code == "error") {
            notify.error(data.message);
          }

          if (data.code == "success") {
            notify.success(data.message);
          }
        })
    })
}
// End Category Edit Form

// Tour Create Form
const tourCreateForm = document.querySelector("#tour-create-form");
if (tourCreateForm) {
  const validator = new JustValidate('#tour-create-form');

  validator
    .addField('#name', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập tên tour!'
      },
    ])
    .onSuccess((event) => {
      const name = event.target.name.value; //Đầy đủ ra là: event.target.elements.name.value
      const category = event.target.category.value;
      const position = event.target.position.value;
      const status = event.target.status.value;
      const avatar = filePond.avatar.getFile()?.file;
      const priceAdult = event.target.priceAdult.value;
      const priceChildren = event.target.priceChildren.value;
      const priceBaby = event.target.priceBaby.value;
      const priceNewAdult = event.target.priceNewAdult.value;
      const priceNewChildren = event.target.priceNewChildren.value;
      const priceNewBaby = event.target.priceNewBaby.value;
      const stockAdult = event.target.stockAdult.value;
      const stockChildren = event.target.stockChildren.value;
      const stockBaby = event.target.stockBaby.value;
      const locations = [];
      const time = event.target.time.value;
      const vehicle = event.target.vehicle.value;
      const departureDate = event.target.departureDate.value;
      const information = adminEditorContent("information"); //cái information trong get là cái id
      const schedules = [];

      // Locations
      const listInputLocation = tourCreateForm.querySelectorAll(`input[name="locations"]`);
      listInputLocation.forEach(input => {
        if (input.checked) {
          locations.push(input.value);
        }
      })
      // End Locations

      // Schedules 
      const listScheduleItem = tourCreateForm.querySelectorAll(".inner-schedule-item");
      listScheduleItem.forEach(item => {
        input = item.querySelector(".inner-schedule-head input");
        const title = input.value;

        const textarea = item.querySelector(".inner-schedule-body textarea");
        const id = textarea.id;
        const description = adminEditorContent(id);
        schedules.push(
          {
            title: title,
            description: description
          }
        );
      })
      // End Schedules 

      // Tạo FormData 
      const formData = new FormData();
      formData.append("name", name);
      formData.append("category", category);
      formData.append("position", position);
      formData.append("status", status);
      formData.append("avatar", avatar);
      formData.append("priceAdult", priceAdult);
      formData.append("priceChildren", priceChildren);
      formData.append("priceBaby", priceBaby);
      formData.append("priceNewAdult", priceNewAdult);
      formData.append("priceNewChildren", priceNewChildren);
      formData.append("priceNewBaby", priceNewBaby);
      formData.append("stockAdult", stockAdult);
      formData.append("stockChildren", stockChildren);
      formData.append("stockBaby", stockBaby);
      formData.append("locations", JSON.stringify(locations));
      formData.append("time", time);
      formData.append("vehicle", vehicle);
      formData.append("departureDate", departureDate);
      formData.append("information", information);
      formData.append("schedules", JSON.stringify(schedules));

      // images 
      if (filePondMulti.images.getFiles().length > 0) {
        filePondMulti.images.getFiles().forEach(item => {
          formData.append("images", item.file);
        })
      }
      // End images 

      fetch(`/${pathAdmin}/tour/create`, {
        method: "POST",
        body: formData
      })
        .then(res => res.json())
        .then(data => {
          if (data.code == "error") {
            notify.error(data.message);
          }

          if (data.code == "success") {
            drawNotify(data.code, data.message);
            window.location.reload();
          }
        })
    })
}
// End Tour Create Form

// Tour Edit Form
const tourEditForm = document.querySelector("#tour-edit-form");
if (tourEditForm) {
  const validator = new JustValidate('#tour-edit-form');

  validator
    .addField('#name', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập tên tour!'
      },
    ])
    .onSuccess((event) => {
      const id = event.target.id.value;
      const name = event.target.name.value; //Đầy đủ ra là: event.target.elements.name.value
      const category = event.target.category.value;
      const position = event.target.position.value;
      const status = event.target.status.value;
      const avatar = filePond.avatar.getFile()?.file;
      const priceAdult = event.target.priceAdult.value;
      const priceChildren = event.target.priceChildren.value;
      const priceBaby = event.target.priceBaby.value;
      const priceNewAdult = event.target.priceNewAdult.value;
      const priceNewChildren = event.target.priceNewChildren.value;
      const priceNewBaby = event.target.priceNewBaby.value;
      const stockAdult = event.target.stockAdult.value;
      const stockChildren = event.target.stockChildren.value;
      const stockBaby = event.target.stockBaby.value;
      const locations = [];
      const time = event.target.time.value;
      const vehicle = event.target.vehicle.value;
      const departureDate = event.target.departureDate.value;
      const information = adminEditorContent("information"); //cái information trong get là cái id
      const schedules = [];

      // Locations
      const listInputLocation = tourEditForm.querySelectorAll(`input[name="locations"]`);
      listInputLocation.forEach(input => {
        if (input.checked) {
          locations.push(input.value);
        }
      })
      // End Locations

      // Schedules 
      const listScheduleItem = tourEditForm.querySelectorAll(".inner-schedule-item");
      listScheduleItem.forEach(item => {
        input = item.querySelector(".inner-schedule-head input");
        const title = input.value;

        const textarea = item.querySelector(".inner-schedule-body textarea");
        const id = textarea.id;
        const description = adminEditorContent(id);
        schedules.push(
          {
            title: title,
            description: description
          }
        );
      })
      // End Schedules 

      // Tạo FormData 
      const formData = new FormData();
      formData.append("name", name);
      formData.append("category", category);
      formData.append("position", position);
      formData.append("status", status);
      formData.append("avatar", avatar);
      formData.append("priceAdult", priceAdult);
      formData.append("priceChildren", priceChildren);
      formData.append("priceBaby", priceBaby);
      formData.append("priceNewAdult", priceNewAdult);
      formData.append("priceNewChildren", priceNewChildren);
      formData.append("priceNewBaby", priceNewBaby);
      formData.append("stockAdult", stockAdult);
      formData.append("stockChildren", stockChildren);
      formData.append("stockBaby", stockBaby);
      formData.append("locations", JSON.stringify(locations));
      formData.append("time", time);
      formData.append("vehicle", vehicle);
      formData.append("departureDate", departureDate);
      formData.append("information", information);
      formData.append("schedules", JSON.stringify(schedules));

      // images 
      if (filePondMulti.images.getFiles().length > 0) {
        filePondMulti.images.getFiles().forEach(item => {
          formData.append("images", item.file);
        })
      }
      // End images 

      fetch(`/${pathAdmin}/tour/edit/${id}`, {
        method: "PATCH",
        body: formData
      })
        .then(res => res.json())
        .then(data => {
          if (data.code == "error") {
            notify.error(data.message);
          }

          if (data.code == "success") {
            notify.success(data.message);
          }
        })
    })
}
// End Tour Edit Form

// Order Edit Form
const orderEditForm = document.querySelector("#order-edit-form");
if (orderEditForm) {
  const validator = new JustValidate('#order-edit-form');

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
    .addField('#phone', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập số điện thoại!'
      },
      {
        rule: 'customRegexp',
        value: /^(0?)(3[2-9]|5[6|8|9]|7[0|6-9]|8[0-6|8|9]|9[0-4|6-9])[0-9]{7}$/,
        errorMessage: 'Số điện thoại không đúng định dạng!'
      },
    ])
    .onSuccess((event) => {
      const id = event.target.id.value;
      const fullName = event.target.fullName.value;
      const phone = event.target.phone.value;
      const note = event.target.note.value;
      const paymentMethod = event.target.paymentMethod.value;
      const paymentStatus = event.target.paymentStatus.value;
      const status = event.target.status.value;

      const dataFinal = {
        fullName: fullName,
        phone: phone,
        note: note,
        paymentMethod: paymentMethod,
        paymentStatus: paymentStatus,
        status: status,
      };

      fetch(`/${pathAdmin}/order/edit/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(dataFinal),
      })
        .then(res => res.json())
        .then(data => {
          if (data.code == "error") {
            notify.error(data.message);
          }

          if (data.code == "success") {
            notify.success(data.message);
          }
        })
    })
}
// End Order Edit Form

// Setting Website Info Form
const settingWebsiteInfoForm = document.querySelector("#setting-website-info-form");
if (settingWebsiteInfoForm) {
  const validator = new JustValidate('#setting-website-info-form');

  validator
    .addField('#websiteName', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập tên website!'
      },
    ])
    .addField('#email', [
      {
        rule: 'email',
        errorMessage: 'Email không đúng định dạng!'
      },
    ])
    .onSuccess((event) => {
      const websiteName = event.target.websiteName.value;
      const phone = event.target.phone.value;
      const email = event.target.email.value;
      const address = event.target.address.value;
      const logo = filePond.logo.getFile()?.file;
      const favicon = filePond.favicon.getFile()?.file;
      const categoryIdSection4 = event.target.categoryIdSection4.value;
      const categoryIdSection6 = event.target.categoryIdSection6.value;

      // Tạo FormData 
      const formData = new FormData();
      formData.append("websiteName", websiteName);
      formData.append("phone", phone);
      formData.append("email", email);
      formData.append("address", address);
      formData.append("logo", logo);
      formData.append("favicon", favicon);
      formData.append("categoryIdSection4", categoryIdSection4);
      formData.append("categoryIdSection6", categoryIdSection6);

      fetch(`/${pathAdmin}/setting/website-info`, {
        method: "PATCH",
        body: formData,
      })
        .then(res => res.json())
        .then(data => {
          if (data.code == "error") {
            notify.error(data.message);
          }

          if (data.code == "success") {
            notify.success(data.message);
          }
        })
    })
}
// End Setting Website Info Form

// Setting Account Admin Create Form
const settingAccountAdminCreateForm = document.querySelector("#setting-account-admin-create-form");
if (settingAccountAdminCreateForm) {
  const validator = new JustValidate('#setting-account-admin-create-form');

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
    .addField('#phone', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập số điện thoại!'
      },
      {
        rule: 'customRegexp',
        value: /^(0?)(3[2-9]|5[6|8|9]|7[0|6-9]|8[0-6|8|9]|9[0-4|6-9])[0-9]{7}$/,
        errorMessage: 'Số điện thoại không đúng định dạng!'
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
    .onSuccess((event) => {
      const fullName = event.target.fullName.value; //Đầy đủ ra là: event.target.elements.fullName.value
      const email = event.target.email.value; //Đầy đủ ra là: event.target.elements.email.value
      const phone = event.target.phone.value;
      const role = event.target.role.value;
      const positionCompany = event.target.positionCompany.value;
      const status = event.target.status.value;
      const password = event.target.password.value; //Đầy đủ ra là: event.target.elements.password.value
      const avatar = filePond.avatar.getFile()?.file;

      // Tạo FormData 
      const formData = new FormData();
      formData.append("fullName", fullName);
      formData.append("email", email);
      formData.append("phone", phone);
      formData.append("role", role);
      formData.append("positionCompany", positionCompany);
      formData.append("status", status);
      formData.append("password", password);
      formData.append("avatar", avatar);

      fetch(`/${pathAdmin}/setting/account-admin/create`, {
        method: "POST",
        body: formData
      })
        .then(res => res.json())
        .then(data => {
          if (data.code == "error") {
            notify.error(data.message);
          }

          if (data.code == "success") {
            drawNotify(data.code, data.message);
            window.location.reload();
          }
        })
    })
}
// End Setting Account Admin Create Form 

// Setting Account Admin Edit Form
const settingAccountAdminEditForm = document.querySelector("#setting-account-admin-edit-form");
if (settingAccountAdminEditForm) {
  const validator = new JustValidate('#setting-account-admin-edit-form');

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
    .addField('#phone', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập số điện thoại!'
      },
      {
        rule: 'customRegexp',
        value: /^(0?)(3[2-9]|5[6|8|9]|7[0|6-9]|8[0-6|8|9]|9[0-4|6-9])[0-9]{7}$/,
        errorMessage: 'Số điện thoại không đúng định dạng!'
      },
    ])

    .addField('#password', [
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
    .onSuccess((event) => {
      const id = event.target.id.value;
      const fullName = event.target.fullName.value; //Đầy đủ ra là: event.target.elements.fullName.value
      const email = event.target.email.value; //Đầy đủ ra là: event.target.elements.email.value
      const phone = event.target.phone.value;
      const role = event.target.role.value;
      const positionCompany = event.target.positionCompany.value;
      const status = event.target.status.value;
      const password = event.target.password.value; //Đầy đủ ra là: event.target.elements.password.value
      const avatar = filePond.avatar.getFile()?.file;

      // Tạo FormData 
      const formData = new FormData();
      formData.append("fullName", fullName);
      formData.append("email", email);
      formData.append("phone", phone);
      formData.append("role", role);
      formData.append("positionCompany", positionCompany);
      formData.append("status", status);
      formData.append("password", password);
      formData.append("avatar", avatar);

      fetch(`/${pathAdmin}/setting/account-admin/edit/${id}`, {
        method: "PATCH",
        body: formData
      })
        .then(res => res.json())
        .then(data => {
          if (data.code == "error") {
            notify.error(data.message);
          }

          if (data.code == "success") {
            notify.success(data.message);
          }
        })
    })
}
// End Setting Account Admin Edit Form 

// Setting Role Ceate Form
const settingRoleCreateForm = document.querySelector("#setting-role-create-form");
if (settingRoleCreateForm) {
  const validator = new JustValidate('#setting-role-create-form');

  validator
    .addField('#name', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập tên nhóm quyền!'
      },
    ])
    .onSuccess((event) => {
      const name = event.target.name.value;
      const description = event.target.description.value;
      const permissions = [];

      // Permissions
      const listInputPermission = settingRoleCreateForm.querySelectorAll(`input[name="permissions"]`);
      listInputPermission.forEach(input => {
        if (input.checked) {
          permissions.push(input.value);
        }
      })
      // End Permissions

      const dataFinal = {
        name: name,
        description: description,
        permissions: permissions
      };

      fetch(`/${pathAdmin}/setting/role/create`, {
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
            window.location.reload();
          }
        })
    })
}
// End Setting Role Ceate Form

// Setting Role Edit Form
const settingRoleEditForm = document.querySelector("#setting-role-edit-form");
if (settingRoleEditForm) {
  const validator = new JustValidate('#setting-role-edit-form');

  validator
    .addField('#name', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập tên nhóm quyền!'
      },
    ])
    .onSuccess((event) => {
      const id = event.target.id.value;
      const name = event.target.name.value;
      const description = event.target.description.value;
      const permissions = [];

      // Permissions
      const listInputPermission = settingRoleEditForm.querySelectorAll(`input[name="permissions"]`);
      listInputPermission.forEach(input => {
        if (input.checked) {
          permissions.push(input.value);
        }
      })
      // End Permissions

      const dataFinal = {
        name: name,
        description: description,
        permissions: permissions
      };

      fetch(`/${pathAdmin}/setting/role/edit/${id}`, {
        method: "PATCH",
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
            notify.success(data.message);
          }
        })
    })
}
// End Setting Role Edit Form

// Profile Edit Form
const profileEditForm = document.querySelector("#profile-edit-form");
if (profileEditForm) {
  const validator = new JustValidate('#profile-edit-form');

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
    .addField('#phone', [
      {
        rule: 'required',
        errorMessage: 'Vui lòng nhập số điện thoại!'
      },
      {
        rule: 'customRegexp',
        value: /^(0?)(3[2-9]|5[6|8|9]|7[0|6-9]|8[0-6|8|9]|9[0-4|6-9])[0-9]{7}$/,
        errorMessage: 'Số điện thoại không đúng định dạng!'
      },
    ])
    .onSuccess((event) => {
      const fullName = event.target.fullName.value; //Đầy đủ ra là: event.target.elements.fullName.value
      const email = event.target.email.value; //Đầy đủ ra là: event.target.elements.email.value
      const phone = event.target.phone.value;
      const avatar = filePond.avatar.getFile()?.file;

      // Tạo FormData 
      const formData = new FormData();
      formData.append("fullName", fullName);
      formData.append("email", email);
      formData.append("phone", phone);
      formData.append("avatar", avatar);

      fetch(`/${pathAdmin}/profile/edit`, {
        method: "PATCH",
        body: formData
      })
        .then(res => res.json())
        .then(data => {
          if (data.code == "error") {
            notify.error(data.message);
          }

          if (data.code == "success") {
            drawNotify(data.code, data.message);
            window.location.reload();
          }
        })
    })
}
// End Profile Edit Form 

// Profile Change Password Form
const profileChangePasswordForm = document.querySelector("#profile-change-password-form");
if (profileChangePasswordForm) {
  const validator = new JustValidate('#profile-change-password-form');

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
        password: password
      }

      fetch(`/${pathAdmin}/profile/change-password`, {
        method: "PATCH",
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
            window.location.href = `/${pathAdmin}/profile/edit`;
          }
        })
    })
}
// End Profile Change Password Form 

// Sider
const sider = document.querySelector(".sider");
if (sider) {
  const pathNameCurrent = location.pathname;
  const splitPathNameCurrent = pathNameCurrent.split("/");
  const menuList = sider.querySelectorAll("a");
  menuList.forEach(item => {
    const href = item.getAttribute("href");
    const splitHref = href.split("/");
    if (splitPathNameCurrent[1] == splitHref[1] && splitPathNameCurrent[2] == splitHref[2]) {
      item.classList.add("active");
    }
  })
}
// End Sider

// Logout
const buttonLogout = document.querySelector(".sider .inner-logout");
if (buttonLogout) {
  buttonLogout.addEventListener("click", () => {
    fetch(`/${pathAdmin}/account/logout`, {
      method: "POST",
    })
      .then(res => res.json())
      .then(data => {
        drawNotify(data.code, data.message);
        window.location.href = `/${pathAdmin}/account/login`;
      })
  })
}
// End Logout 

// Button Delete
const listButtonDelete = document.querySelectorAll("[button-delete]");
if (listButtonDelete.length > 0) {
  listButtonDelete.forEach(button => {
    button.addEventListener("click", () => {
      const dataApi = button.getAttribute("data-api");

      fetch(dataApi, {
        method: "PATCH",
      })
        .then(res => res.json())
        .then(data => {
          drawNotify(data.code, data.message);
          window.location.reload();
        })
    })
  })
}
// End Button Delete 

// Button Undo
const listButtonUndo = document.querySelectorAll("[button-undo]");
if (listButtonUndo.length > 0) {
  listButtonUndo.forEach(button => {
    button.addEventListener("click", () => {
      const dataApi = button.getAttribute("data-api");

      fetch(dataApi, {
        method: "PATCH",
      })
        .then(res => res.json())
        .then(data => {
          drawNotify(data.code, data.message);
          window.location.reload();
        })
    })
  })
}
// End Button Undo 

// Button Destroy
const listButtonDestroy = document.querySelectorAll("[button-destroy]");
if (listButtonDestroy.length > 0) {
  listButtonDestroy.forEach(button => {
    button.addEventListener("click", () => {
      const isConfirm = confirm("Bạn có chắc chắn muốn xoá? Hành động này sẽ không thể khôi phục lại bản ghi.");

      if (isConfirm) {
        const dataApi = button.getAttribute("data-api");

        fetch(dataApi, {
          method: "DELETE",
        })
          .then(res => res.json())
          .then(data => {
            drawNotify(data.code, data.message);
            window.location.reload();
          })
      }
    })
  })
}
// End Button Destroy 

const filterFields = {
  "filter-status": "status",
  "filter-created-by": "createdBy",
  "filter-start-date": "startDate",
  "filter-end-date": "endDate"
};
const filterInputs = document.querySelectorAll("[filter-status], [filter-created-by], [filter-start-date], [filter-end-date], [data-filter]");
const filterUrl = new URL(window.location.href);
const filterNames = [];
for (const input of filterInputs) {
  const attribute = Object.keys(filterFields).find(name => input.hasAttribute(name));
  const key = input.dataset.filter || filterFields[attribute];
  filterNames.push(key);
  input.value = filterUrl.searchParams.get(key) || "";
  if (input.tagName === "SELECT" && input.selectedIndex < 0) input.selectedIndex = 0;
  input.addEventListener("change", () => {
    if (input.value) filterUrl.searchParams.set(key, input.value);
    else filterUrl.searchParams.delete(key);
    filterUrl.searchParams.delete("page");
    window.location.href = filterUrl.href;
  });
}

document.querySelector("[filter-reset]")?.addEventListener("click", () => {
  for (const key of [...filterNames, "page", "keyword"]) filterUrl.searchParams.delete(key);
  window.location.href = filterUrl.href;
});

// Check All
const checkAll = document.querySelector("[check-all]");
if (checkAll) {
  checkAll.addEventListener("click", () => {
    const listCheckItem = document.querySelectorAll("[check-item]");
    listCheckItem.forEach(item => {
      item.checked = checkAll.checked;
    })
  })
}
// End Check All 

// Change Multi
const changMulti = document.querySelector("[change-multi]");
if (changMulti) {
  const select = changMulti.querySelector("select");
  const button = changMulti.querySelector("button");
  const dataApi = changMulti.getAttribute("data-api");

  button.addEventListener("click", () => {
    const value = select.value;
    const ids = [];

    const listInputCheck = document.querySelectorAll("[check-item]:checked");
    listInputCheck.forEach(input => {
      const id = input.getAttribute("check-item");
      ids.push(id);
    })

    if (value && ids.length > 0) {
      const dataFinal = {
        value: value,
        ids: ids,
      };

      fetch(dataApi, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(dataFinal)
      })
        .then(res => res.json())
        .then(data => {
          drawNotify(data.code, data.message);
          window.location.reload();
        })
    }
  })
}
// End Change Multi 

// Search 
const search = document.querySelector("[search]");
if (search) {
  const url = new URL(window.location.href);
  search.addEventListener("keyup", (event) => {
    if (event.code == "Enter") {
      const value = search.value;
      if (value) {
        url.searchParams.set("keyword", value);
      } else {
        url.searchParams.delete("keyword");
      }
      url.searchParams.delete("page");
      window.location.href = url.href;
    }
  })

  // Hiển thị giá trị mặc định 
  const valueCurrent = url.searchParams.get("keyword");
  if (valueCurrent) {
    search.value = valueCurrent;
  }
}
// End Search 

// Box Pagination
const boxPagination = document.querySelector("[box-pagination]");
if (boxPagination) {
  const url = new URL(window.location.href);

  boxPagination.addEventListener("change", () => {
    const value = boxPagination.value;
    if (value) {
      url.searchParams.set("page", value);
    } else {
      url.searchParams.delete("page");
    }
    window.location.href = url.href;
  })

  // Hiển thị giá trị mặc định 
  const valueCurrent = url.searchParams.get("page");
  if (valueCurrent) {
    boxPagination.value = valueCurrent;
  }
}
// End Box Pagination 