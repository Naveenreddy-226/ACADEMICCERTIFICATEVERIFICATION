'use strict';

const grpc = require('@grpc/grpc-js');
const { connect, signers } = require('@hyperledger/fabric-gateway');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/* ===============================
   Fabric Network Details
================================ */
const channelName = 'mychannel';
const chaincodeName = 'certificate_chaincode';
const mspId = 'Org1MSP';

/* ===============================
   Paths (test-network)
================================ */
const cryptoPath = path.resolve(
  __dirname,
  '../../test-network/organizations/peerOrganizations/org1.example.com'
);

const certPath = path.join(
  cryptoPath,
  'users/Admin@org1.example.com/msp/signcerts/cert.pem'
);

const keyDirPath = path.join(
  cryptoPath,
  'users/Admin@org1.example.com/msp/keystore'
);

const tlsCertPath = path.resolve(
  __dirname,
  '../../test-network/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt'
);

/* ===============================
   gRPC Connection
================================ */
function newGrpcConnection() {
  const tlsRootCert = fs.readFileSync(tlsCertPath);
  const credentials = grpc.credentials.createSsl(tlsRootCert);

  return new grpc.Client('localhost:7051', credentials);
}

/* ===============================
   Identity
================================ */
function newIdentity() {
  const credentials = fs.readFileSync(certPath);
  return { mspId, credentials };
}

/* ===============================
   Signer
================================ */
function newSigner() {
  const files = fs.readdirSync(keyDirPath);
  const keyPath = path.join(keyDirPath, files[0]);
  const privateKeyPem = fs.readFileSync(keyPath);
  const privateKey = crypto.createPrivateKey(privateKeyPem);
  return signers.newPrivateKeySigner(privateKey);
}

/* ===============================
   Contract
================================ */
async function getContract() {
  const client = newGrpcConnection();

  const gateway = connect({
    client,
    identity: newIdentity(),
    signer: newSigner()
  });

  const network = gateway.getNetwork(channelName);
  return network.getContract(chaincodeName);
}

module.exports = { getContract };
