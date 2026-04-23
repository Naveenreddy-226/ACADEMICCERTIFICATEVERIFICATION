'use strict';

const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const multer = require('multer');
const fs = require('fs');

const { getContract } = require('./fabric/gateway');
const generatePDF = require('./utils/pdfGenerator');
const generateHash = require('./utils/hashUtil');

const upload = multer({ dest: 'uploads/' });

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

/* ===============================
   CREATE CERTIFICATE (PDF + HASH)
================================ */
app.post('/createcertificate', async (req, res) => {
  try {
    const cert = req.body;

    const pdfPath = await generatePDF(cert);
    const pdfHash = generateHash(pdfPath);

    const contract = await getContract();
    await contract.submitTransaction(
      'CreateCertificate',
      cert.id,
      cert.student,
      cert.course,
      cert.university,
      cert.issueDate,
      cert.grade,
      cert.issuedBy,
      pdfHash
    );

    res.json({
      message: 'Certificate created successfully',
      pdfHash
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* ===============================
   DOWNLOAD CERTIFICATE PDF
================================ */
app.get('/certificate/:id/pdf', (req, res) => {
  const filePath = `certificates/${req.params.id}.pdf`;
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'PDF not found' });
  }
  res.download(filePath);
});

/* ===============================
   QUERY CERTIFICATE
================================ */
app.get('/querycertificate/:id', async (req, res) => {
  try {
    const contract = await getContract();
    const result = await contract.evaluateTransaction('QueryCertificate', req.params.id);

    const jsonString = Buffer.from(result).toString('utf8');
    res.json(JSON.parse(jsonString));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* ===============================
   VERIFY CERTIFICATE STATUS
================================ */
app.get('/certificate/:id/verify', async (req, res) => {
  try {
    const contract = await getContract();
    const result = await contract.evaluateTransaction('VerifyCertificate', req.params.id);

    const status = Buffer.from(result).toString('utf8');
    res.json({ status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* ===============================
   VERIFY CERTIFICATE PDF
================================ */
app.post('/verify-pdf/:id', upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'PDF file missing' });
    }

    // 1️⃣ Hash uploaded PDF
    const uploadedHash = generateHash(req.file.path);

    // 2️⃣ Get blockchain certificate
    const contract = await getContract();
    const result = await contract.evaluateTransaction('QueryCertificate', req.params.id);

    const jsonString = Buffer.from(result).toString('utf8');
    const cert = JSON.parse(jsonString);

    fs.unlinkSync(req.file.path); // cleanup temp file

    // 3️⃣ Compare hashes
    if (uploadedHash === cert.pdfHash) {
      res.json({ verified: true, message: 'PDF is AUTHENTIC' });
    } else {
      res.json({ verified: false, message: 'PDF is TAMPERED' });
    }

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/* ===============================
   GET ALL CERTIFICATES
================================ */
app.get('/certificates', async (req, res) => {
  try {
    const contract = await getContract();
    const result = await contract.evaluateTransaction('GetAllCertificates');

    const jsonString = Buffer.from(result).toString('utf8');
    res.json(JSON.parse(jsonString));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
/* ===============================
   REVOKE CERTIFICATE
================================ */
app.post('/certificate/:id/revoke', async (req, res) => {
  try {
    const contract = await getContract();

    await contract.submitTransaction(
      'RevokeCertificate',
      req.params.id
    );

    res.json({ message: 'Certificate revoked successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


/* ===============================
   REISSUE CERTIFICATE (ALL FIELDS)
================================ */
app.post('/certificate/:id/reissue', async (req, res) => {
  try {
    const {
      student,
      course,
      university,
      issueDate,
      grade,
      issuedBy
    } = req.body;

    if (
      !student || !course || !university ||
      !issueDate || !grade || !issuedBy
    ) {
      return res.status(400).json({
        error: 'All fields are required for reissue'
      });
    }

    const contract = await getContract();

    // 1️⃣ Generate NEW PDF with corrected details
    const newCert = {
      id: req.params.id, // temp (chaincode creates new ID)
      student,
      course,
      university,
      issueDate,
      grade,
      issuedBy
    };

    const pdfPath = await generatePDF(newCert);
    const pdfHash = generateHash(pdfPath);

    // 2️⃣ Call chaincode ReissueCertificate
    const result = await contract.submitTransaction(
      'ReissueCertificate',
      req.params.id,   // old certificate ID
      student,
      course,
      university,
      issueDate,
      grade,
      issuedBy,
      pdfHash
    );

    res.json({
      message: 'Certificate reissued successfully',
      newCertificateId: result.toString()
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});



/* ===============================
   SERVER
================================ */
const PORT = 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Backend running at http://localhost:${PORT}`);
});
