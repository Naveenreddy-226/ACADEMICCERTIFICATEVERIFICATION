// 🔒 HARDCODED BACKEND URL
const API = "http://localhost:3000";

/* SECTION SWITCH */
function showSection(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.add('hidden'));
  document.getElementById(id).classList.remove('hidden');
}

/* ===============================
   CREATE CERTIFICATE
================================ */
document.getElementById('createForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const data = {
    id: id.value,
    student: student.value,
    course: course.value,
    university: university.value,
    issueDate: issueDate.value,
    grade: grade.value,
    issuedBy: issuedBy.value
  };

  const res = await fetch(`${API}/createcertificate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });

  const result = await res.json();
  createResult.innerText = result.message || result.error;
});

/* ===============================
   VERIFY PDF
================================ */
async function verifyPDF() {
  const certId = verifyId.value;
  const file = pdfFile.files[0];

  if (!certId || !file) {
    alert("Certificate ID and PDF required");
    return;
  }

  const formData = new FormData();
  formData.append("pdf", file);

  const res = await fetch(`${API}/verify-pdf/${certId}`, {
    method: "POST",
    body: formData
  });

  const result = await res.json();
  verifyResult.innerText = result.message || result.error;
}

async function revokeCertificate() {
  const certId = document.getElementById("revokeId").value;

  if (!certId) {
    alert("Certificate ID is required");
    return;
  }

  if (!confirm("Are you sure you want to revoke this certificate?")) return;

  const res = await fetch(
    `http://localhost:3000/certificate/${certId}/revoke`,
    { method: "POST" }
  );

  const result = await res.json();
  document.getElementById("revokeResult").innerText =
    result.message || result.error;
}


async function reissueCertificate() {
  const oldId = document.getElementById("oldId").value;

  const data = {
    student: rStudent.value,
    course: rCourse.value,
    university: rUniversity.value,
    issueDate: rIssueDate.value,
    grade: rGrade.value,
    issuedBy: rIssuedBy.value
  };

  if (!oldId || Object.values(data).some(v => !v)) {
    alert("All fields are required for reissue");
    return;
  }

  const res = await fetch(
    `http://localhost:3000/certificate/${oldId}/reissue`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    }
  );

  const result = await res.json();

  if (result.newCertificateId) {
    document.getElementById("reissueResult").innerText =
      `Reissued successfully. New Certificate ID: ${result.newCertificateId}`;
  } else {
    document.getElementById("reissueResult").innerText =
      result.error || "Reissue failed";
  }
}


/* ===============================
   LOAD ALL CERTIFICATES
================================ */
async function loadCertificates() {
  const res = await fetch(`${API}/certificates`);
  const data = await res.json();

  certTable.innerHTML = "";

  data.forEach(c => {
    certTable.innerHTML += `
      <tr>
        <td>${c.id}</td>
        <td>${c.student}</td>
        <td>${c.course}</td>
        <td>${c.university}</td>
        <td>${c.status}</td>
        <td>
          <a href="${API}/certificate/${c.id}/pdf" target="_blank">Download</a>
        </td>
        <td>
          <a href="${API}/certificate/${c.id}/verify" target="_blank">Status</a>
        </td>
      </tr>
    `;
  });
}
