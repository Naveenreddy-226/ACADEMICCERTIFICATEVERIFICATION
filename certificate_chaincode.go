package main

import (
	"encoding/json"
	"fmt"

	"github.com/hyperledger/fabric-contract-api-go/contractapi"
)


// =======================
// Smart Contract
// =======================

type SmartContract struct {
	contractapi.Contract
}


// =======================
// Certificate Structure
// =======================

type Certificate struct {
	ID         string `json:"id"`
	Student    string `json:"student"`
	Course     string `json:"course"`
	University string `json:"university"`
	IssueDate  string `json:"issueDate"`
	Grade      string `json:"grade"`
	Status     string `json:"status"`     // valid | revoked
	IssuedBy   string `json:"issuedBy"`
	PDFHash    string `json:"pdfHash"`
}


// =======================
// Access Control Helper
// =======================

func (s *SmartContract) requireOrg(
	ctx contractapi.TransactionContextInterface,
	allowedMSP string,
) error {

	mspID, err := ctx.GetClientIdentity().GetMSPID()
	if err != nil {
		return fmt.Errorf("failed to get MSP ID: %v", err)
	}

	if mspID != allowedMSP {
		return fmt.Errorf("access denied for MSP %s", mspID)
	}

	return nil
}


// =======================
// Create Certificate (Org1 ONLY)
// =======================

func (s *SmartContract) CreateCertificate(
	ctx contractapi.TransactionContextInterface,
	id string,
	student string,
	course string,
	university string,
	issueDate string,
	grade string,
	issuedBy string,
	pdfHash string,
) error {

	// Only Org1 (University) can issue certificates
	if err := s.requireOrg(ctx, "Org1MSP"); err != nil {
		return err
	}

	exists, err := s.CertificateExists(ctx, id)
	if err != nil {
		return err
	}
	if exists {
		return fmt.Errorf("certificate %s already exists", id)
	}

	cert := Certificate{
		ID:         id,
		Student:    student,
		Course:     course,
		University: university,
		IssueDate:  issueDate,
		Grade:      grade,
		Status:     "valid",
		IssuedBy:   issuedBy,
		PDFHash:    pdfHash,
	}

	data, err := json.Marshal(cert)
	if err != nil {
		return err
	}

	return ctx.GetStub().PutState(id, data)
}


// =======================
// Revoke Certificate (Org1 ONLY)
// =======================

func (s *SmartContract) RevokeCertificate(
	ctx contractapi.TransactionContextInterface,
	id string,
) error {

	if err := s.requireOrg(ctx, "Org1MSP"); err != nil {
		return err
	}

	cert, err := s.QueryCertificate(ctx, id)
	if err != nil {
		return err
	}

	if cert.Status == "revoked" {
		return fmt.Errorf("certificate %s is already revoked", id)
	}

	cert.Status = "revoked"

	data, err := json.Marshal(cert)
	if err != nil {
		return err
	}

	return ctx.GetStub().PutState(id, data)
}


// =======================
// Reissue Certificate (Org1 ONLY)
// =======================

func (s *SmartContract) ReissueCertificate(
	ctx contractapi.TransactionContextInterface,
	oldID string,
	student string,
	course string,
	university string,
	issueDate string,
	grade string,
	issuedBy string,
	pdfHash string,
) (string, error) {

	// Only Org1 (University) can reissue
	if err := s.requireOrg(ctx, "Org1MSP"); err != nil {
		return "", err
	}

	// Fetch old certificate
	oldCert, err := s.QueryCertificate(ctx, oldID)
	if err != nil {
		return "", err
	}

	// Old certificate MUST be revoked
	if oldCert.Status != "revoked" {
		return "", fmt.Errorf("certificate %s must be revoked before reissue", oldID)
	}

	// Generate new unique ID (CERT111-R1, CERT111-R2, ...)
	i := 1
	var newID string
	for {
		newID = fmt.Sprintf("%s-R%d", oldID, i)
		exists, _ := s.CertificateExists(ctx, newID)
		if !exists {
			break
		}
		i++
	}

	// Create NEW corrected certificate
	newCert := Certificate{
		ID:         newID,
		Student:    student,
		Course:     course,
		University: university,
		IssueDate:  issueDate,
		Grade:      grade,
		Status:     "valid",
		IssuedBy:   issuedBy,
		PDFHash:    pdfHash,
	}

	data, err := json.Marshal(newCert)
	if err != nil {
		return "", err
	}

	err = ctx.GetStub().PutState(newID, data)
	if err != nil {
		return "", err
	}

	return newID, nil
}

// =======================
// Query Certificate (Org1 + Org2)
// =======================

func (s *SmartContract) QueryCertificate(
	ctx contractapi.TransactionContextInterface,
	id string,
) (*Certificate, error) {

	data, err := ctx.GetStub().GetState(id)
	if err != nil {
		return nil, err
	}

	if data == nil {
		return nil, fmt.Errorf("certificate %s does not exist", id)
	}

	var cert Certificate
	err = json.Unmarshal(data, &cert)
	if err != nil {
		return nil, err
	}

	return &cert, nil
}


// =======================
// Verify Certificate Status
// =======================

func (s *SmartContract) VerifyCertificate(
	ctx contractapi.TransactionContextInterface,
	id string,
) (string, error) {

	cert, err := s.QueryCertificate(ctx, id)
	if err != nil {
		return "", err
	}

	if cert.Status == "revoked" {
		return "Certificate is NOT valid (revoked)", nil
	}

	return "Certificate is VALID", nil
}


// =======================
// Get All Certificates
// =======================

func (s *SmartContract) GetAllCertificates(
	ctx contractapi.TransactionContextInterface,
) ([]*Certificate, error) {

	resultsIterator, err := ctx.GetStub().GetStateByRange("", "")
	if err != nil {
		return nil, err
	}
	defer resultsIterator.Close()

	var certificates []*Certificate

	for resultsIterator.HasNext() {
		queryResponse, err := resultsIterator.Next()
		if err != nil {
			return nil, err
		}

		var cert Certificate
		err = json.Unmarshal(queryResponse.Value, &cert)
		if err != nil {
			return nil, err
		}

		certificates = append(certificates, &cert)
	}

	return certificates, nil
}


// =======================
// Helper: Certificate Exists
// =======================

func (s *SmartContract) CertificateExists(
	ctx contractapi.TransactionContextInterface,
	id string,
) (bool, error) {

	data, err := ctx.GetStub().GetState(id)
	if err != nil {
		return false, err
	}

	return data != nil, nil
}


// =======================
// Main
// =======================

func main() {
	chaincode, err := contractapi.NewChaincode(&SmartContract{})
	if err != nil {
		panic(fmt.Sprintf("Error creating chaincode: %v", err))
	}

	if err := chaincode.Start(); err != nil {
		panic(fmt.Sprintf("Error starting chaincode: %v", err))
	}
}
