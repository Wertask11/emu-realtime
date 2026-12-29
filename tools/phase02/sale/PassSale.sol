// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/*
  公式パス第二弾の販売用コントラクト（確認用。2026-12-22 創業者「a はやっていいよ」= テスト用の網とテスト用のトークンだけで作って試す）。
  本物の JPYC・NFT・本番には使わない。本番に置く前に、監査と創業者の承認が別に要る。

  しくみ（「払ったのに届かない」を防ぐ）:
  - 運営は、売るパスを運営自身の署名でこのコントラクトへ預ける（運営の鍵はサーバーに置かない）。
  - 買う人が buy(id, maxPrice) を呼ぶと、1 回の取引の中で
      JPYC（買う人 → 運営の受取先）と パス（このコントラクト → 買う人）が同時に動く。
    どちらかが失敗すれば両方とも元に戻る。
  - JPYC の承認は、その値段ぶんだけ（無制限の承認は求めない）。
  - 値段が変わっても、買う人が見た値段（maxPrice）より高くは払わない。
  - 運営は、売れ残りを引き取れる。止める（pause）こともできる。
  カード（Stripe）で払った人（2026-12-23 創業者「方法１でやる」）:
  - 届ける役（fulfiller）の鍵だけが deliver を呼べる。できるのは「預けてあるパスを 1 つ、注文番号つきで渡す」ことだけ。
    JPYC・値段・受取先・停止・引き取りには触れられない。同じ注文番号では二度渡せない。運営はいつでも届ける役を替えられる（鍵の作り直し）。
  - 鍵が盗まれても失うのは預けたパスの在庫だけ。届ける役の鍵は運営の本物のウォレットとは別にする。置き場所は未決定。
  まだ決めていないこと: 1 人何体まで、ガス代の運営負担のしかた、届ける役の鍵の置き場所。
*/

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC1155} from "@openzeppelin/contracts/token/ERC1155/IERC1155.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract PassSale is ERC1155Holder, Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC1155 public immutable pass;
    IERC20 public immutable jpyc;
    address public treasury;
    mapping(uint256 => uint256) public price;
    address public fulfiller;
    mapping(bytes32 => bool) public delivered;

    event Sold(uint256 indexed id, address indexed buyer, uint256 price);
    event PriceSet(uint256 indexed id, uint256 price);
    event TreasurySet(address treasury);
    event Withdrawn(uint256 indexed id, uint256 amount, address to);
    event FulfillerSet(address fulfiller);
    event Delivered(uint256 indexed id, address indexed to, bytes32 indexed orderId);

    error NotForSale(uint256 id);
    error SoldOut(uint256 id);
    error PriceAboveMax(uint256 price, uint256 maxPrice);
    error WrongToken();
    error ZeroAddress();
    error NotFulfiller();
    error AlreadyDelivered(bytes32 orderId);

    constructor(IERC1155 pass_, IERC20 jpyc_, address treasury_, address owner_) Ownable(owner_) {
        if (address(pass_) == address(0) || address(jpyc_) == address(0) || treasury_ == address(0)) revert ZeroAddress();
        pass = pass_; jpyc = jpyc_; treasury = treasury_;
    }

    function available(uint256 id) public view returns (uint256) { return pass.balanceOf(address(this), id); }

    function buy(uint256 id, uint256 maxPrice) external nonReentrant whenNotPaused {
        uint256 p = price[id];
        if (p == 0) revert NotForSale(id);
        if (p > maxPrice) revert PriceAboveMax(p, maxPrice);
        if (available(id) == 0) revert SoldOut(id);
        jpyc.safeTransferFrom(msg.sender, treasury, p);
        pass.safeTransferFrom(address(this), msg.sender, id, 1, "");
        emit Sold(id, msg.sender, p);
    }

    // カードで払い終わった注文に、パスを 1 つ渡す（届ける役だけ）
    function deliver(uint256 id, address to, bytes32 orderId) external nonReentrant whenNotPaused {
        if (msg.sender != fulfiller || fulfiller == address(0)) revert NotFulfiller();
        if (to == address(0)) revert ZeroAddress();
        if (delivered[orderId]) revert AlreadyDelivered(orderId);
        if (price[id] == 0) revert NotForSale(id);
        if (available(id) == 0) revert SoldOut(id);
        delivered[orderId] = true;
        pass.safeTransferFrom(address(this), to, id, 1, "");
        emit Delivered(id, to, orderId);
    }

    function setFulfiller(address f) external onlyOwner { fulfiller = f; emit FulfillerSet(f); }   // address(0) で止める
    function setPrice(uint256 id, uint256 p) external onlyOwner { price[id] = p; emit PriceSet(id, p); }
    function setTreasury(address t) external onlyOwner { if (t == address(0)) revert ZeroAddress(); treasury = t; emit TreasurySet(t); }
    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }
    function withdraw(uint256 id, uint256 amount, address to) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        pass.safeTransferFrom(address(this), to, id, amount, "");
        emit Withdrawn(id, amount, to);
    }

    // 預けられるのは、決めたパスのコントラクトのものだけ
    function onERC1155Received(address op, address from, uint256 id, uint256 v, bytes memory d) public override returns (bytes4) {
        if (msg.sender != address(pass)) revert WrongToken();
        return super.onERC1155Received(op, from, id, v, d);
    }
    function onERC1155BatchReceived(address op, address from, uint256[] memory ids, uint256[] memory vs, bytes memory d) public override returns (bytes4) {
        if (msg.sender != address(pass)) revert WrongToken();
        return super.onERC1155BatchReceived(op, from, ids, vs, d);
    }
}
