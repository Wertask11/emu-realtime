// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

// 確認用だけの偽物。本物の JPYC・公式パスとは別物で、テスト用の網の外では使わない。
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";

contract TestJPYC is ERC20 {
    constructor() ERC20("Test JPYC (not real)", "tJPYC") {}
    function mint(address to, uint256 v) external { _mint(to, v); }
}

contract TestPass is ERC1155 {
    constructor(address operator, uint256 n) ERC1155("") { for (uint256 i = 1; i <= n; i++) _mint(operator, i, 1, ""); }
}
