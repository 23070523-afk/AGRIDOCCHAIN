// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract DocumentRegistry {
    enum Status { Missing, Issued, SurrenderRequested, Closed }
    enum Transfer { None, Pending, Rejected, Accepted }
    struct Bill {
        address carrier;
        address exporter;
        address importer;
        address controller;
        bytes32 digest;
        string cid;
        Status status;
        bool paid;
        Transfer transfer;
    }

    address public immutable carrier;
    mapping(bytes32 => Bill) private bills;
    event Changed(bytes32 indexed id, address indexed actor, uint8 indexed action);

    constructor(address carrier_) {
        require(carrier_ != address(0), "Invalid carrier");
        carrier = carrier_;
    }

    function issue(bytes32 id, bytes32 digest, string calldata cid, address exporter, address importer) external {
        require(msg.sender == carrier, "Carrier only");
        require(bills[id].status == Status.Missing, "Duplicate bill");
        require(exporter != address(0) && importer != address(0) &&
            exporter != importer && exporter != carrier && importer != carrier, "Invalid parties");
        require(digest != bytes32(0) && bytes(cid).length != 0, "Missing document");
        bills[id] = Bill(carrier, exporter, importer, exporter, digest, cid, Status.Issued, false, Transfer.None);
        emit Changed(id, msg.sender, 0);
    }

    function getBill(bytes32 id) external view returns (Bill memory) {
        return bills[id];
    }

    function confirmSimulatedPayment(bytes32 id) external {
        Bill storage bill = bills[id];
        require(bill.status == Status.Issued && msg.sender == bill.exporter &&
            msg.sender == bill.controller && !bill.paid, "Payment unavailable");
        bill.paid = true;
        emit Changed(id, msg.sender, 1);
    }

    function requestTransfer(bytes32 id) external {
        Bill storage bill = bills[id];
        require(bill.status == Status.Issued && msg.sender == bill.exporter &&
            msg.sender == bill.controller && bill.paid, "Transfer unavailable");
        require(bill.transfer == Transfer.None || bill.transfer == Transfer.Rejected, "Transfer already requested");
        bill.transfer = Transfer.Pending;
        emit Changed(id, msg.sender, 2);
    }

    function respond(bytes32 id, bool accept) external {
        Bill storage bill = bills[id];
        require(bill.status == Status.Issued && bill.transfer == Transfer.Pending &&
            msg.sender == bill.importer && bill.controller == bill.exporter, "Response unavailable");
        bill.transfer = accept ? Transfer.Accepted : Transfer.Rejected;
        if (accept) bill.controller = bill.importer;
        emit Changed(id, msg.sender, accept ? 3 : 4);
    }

    function requestSurrender(bytes32 id) external {
        Bill storage bill = bills[id];
        require(bill.status == Status.Issued && bill.transfer == Transfer.Accepted &&
            msg.sender == bill.importer && msg.sender == bill.controller, "Surrender unavailable");
        bill.status = Status.SurrenderRequested;
        emit Changed(id, msg.sender, 5);
    }

    function close(bytes32 id) external {
        Bill storage bill = bills[id];
        require(bill.status == Status.SurrenderRequested && msg.sender == bill.carrier, "Closure unavailable");
        bill.status = Status.Closed;
        bill.controller = bill.carrier;
        emit Changed(id, msg.sender, 6);
    }
}
