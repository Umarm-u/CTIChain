// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract ThreatIntelligence {

    // ─── Structs ──────────────────────────────────────────────────────────────

    struct Threat {
        uint256 id;
        address submitter;
        string threatType;   // "IP", "DOMAIN", "HASH"
        string indicator;    // the actual IoC value
        string description;
        uint256 severity;    // 1–10
        uint256 timestamp;
        // metadataRef: keccak256(abi.encodePacked(indicator, description)).
        // Verified on-chain inside submitThreat() — prevents hash/content mismatch.
        bytes32 metadataRef;
        uint256 upvotes;
        uint256 downvotes;
    }

    struct Organization {
        string name;
        string orgType;      // "Enterprise", "CERT", "Security Vendor", "Government"
        bool isRegistered;
        uint256 joinedAt;
    }

    // ─── State ────────────────────────────────────────────────────────────────

    uint256 public threatCount;
    mapping(uint256 => Threat) public threats;
    mapping(address => uint256) public reputation;
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    mapping(string => bool) public indicatorExists;
    mapping(address => Organization) public organizations;

    // ─── Events ───────────────────────────────────────────────────────────────

    event ThreatSubmitted(uint256 indexed id, address indexed submitter, string indicator);
    event ThreatVoted(uint256 indexed id, address voter, bool upvote);
    event ReputationUpdated(address indexed user, uint256 newReputation);
    event OrganizationRegistered(address indexed org, string name, string orgType);

    // ─── Functions ────────────────────────────────────────────────────────────

    function submitThreat(
        string memory _type,
        string memory _indicator,
        string memory _description,
        uint256 _severity,
        bytes32 _metadataRef
    ) external returns (uint256) {
        require(bytes(_type).length > 0, "Type cannot be empty");
        require(bytes(_indicator).length > 0, "Indicator cannot be empty");
        require(bytes(_description).length > 0, "Description cannot be empty");
        require(_severity >= 1 && _severity <= 10, "Severity must be 1-10");
        require(!indicatorExists[_indicator], "Indicator already exists on chain");
        bytes32 expectedHash = keccak256(abi.encodePacked(_indicator, _description));
        require(_metadataRef == expectedHash, "Hash mismatch");

        threatCount++;
        indicatorExists[_indicator] = true;

        threats[threatCount] = Threat({
            id: threatCount,
            submitter: msg.sender,
            threatType: _type,
            indicator: _indicator,
            description: _description,
            severity: _severity,
            timestamp: block.timestamp,
            metadataRef: _metadataRef,
            upvotes: 0,
            downvotes: 0
        });

        reputation[msg.sender] += 10;
        emit ThreatSubmitted(threatCount, msg.sender, _indicator);
        emit ReputationUpdated(msg.sender, reputation[msg.sender]);
        return threatCount;
    }

    function vote(uint256 _id, bool _upvote) external {
        require(_id > 0 && _id <= threatCount, "Invalid threat ID");
        require(!hasVoted[_id][msg.sender], "Already voted on this threat");
        require(threats[_id].submitter != msg.sender, "Cannot vote on own submission");

        hasVoted[_id][msg.sender] = true;

        if (_upvote) {
            threats[_id].upvotes++;
            address submitter = threats[_id].submitter;
            reputation[submitter] += 5;
            emit ReputationUpdated(submitter, reputation[submitter]);
        } else {
            threats[_id].downvotes++;
        }

        emit ThreatVoted(_id, msg.sender, _upvote);
    }

    function getAllThreats() external view returns (Threat[] memory) {
        Threat[] memory all = new Threat[](threatCount);
        for (uint256 i = 1; i <= threatCount; i++) {
            all[i - 1] = threats[i];
        }
        return all;
    }

    function getReputation(address _user) external view returns (uint256) {
        return reputation[_user];
    }

    function registerOrganization(
        string memory _name,
        string memory _orgType
    ) external {
        require(!organizations[msg.sender].isRegistered, "Already registered");
        require(bytes(_name).length > 0, "Name cannot be empty");

        organizations[msg.sender] = Organization({
            name: _name,
            orgType: _orgType,
            isRegistered: true,
            joinedAt: block.timestamp
        });

        emit OrganizationRegistered(msg.sender, _name, _orgType);
    }

    function getOrganization(address _addr) external view returns (Organization memory) {
        return organizations[_addr];
    }
}
