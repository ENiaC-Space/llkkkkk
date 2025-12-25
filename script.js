// Contract Addresses
const CONTRACT_ADDRESSES = {
    ENIAC_TOKEN: "0xafF339de48848d0F8B5704909Ac94e8E8D7E3415",
    MASTERCHEF: "0x564DF71B75855d63c86a267206Cd0c9e35c92789",
    VAULT: "0x1d30e4a1357C6e9ee2a983348aFDb558A1BD2976"
};

// Contract ABIs (Simplified)
const ENIAC_ABI = [
    "function balanceOf(address owner) view returns (uint256)",
    "function decimals() view returns (uint8)",
    "function symbol() view returns (string)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function approve(address spender, uint256 amount) returns (bool)"
];

const MASTERCHEF_ABI = [
    "function poolLength() view returns (uint256)",
    "function poolInfo(uint256) view returns (address lpToken, uint256 allocPoint, uint256 lastRewardBlock, uint256 accANTPerShare)",
    "function userInfo(uint256, address) view returns (uint256 amount, uint256 rewardDebt)",
    "function pendingANT(uint256 _pid, address _user) view returns (uint256)",
    "function deposit(uint256 _pid, uint256 _amount)",
    "function withdraw(uint256 _pid, uint256 _amount)"
];

// Global State
let provider = null;
let signer = null;
let userAddress = null;
let eniacContract = null;
let masterchefContract = null;
let isConnected = false;

// DOM Elements
const connectBtn = document.getElementById('connectBtn');
const networkBadge = document.getElementById('networkBadge');
const walletBalance = document.getElementById('walletBalance');
const stakedAmount = document.getElementById('stakedAmount');
const pendingRewards = document.getElementById('pendingRewards');
const availableBalance = document.getElementById('availableBalance');
const stakeAmount = document.getElementById('stakeAmount');
const maxBtn = document.getElementById('maxBtn');
const approveBtn = document.getElementById('approveBtn');
const stakeBtn = document.getElementById('stakeBtn');
const unstakeBtn = document.getElementById('unstakeBtn');
const claimBtn = document.getElementById('claimBtn');
const transactionModal = document.getElementById('transactionModal');
const modalMessage = document.getElementById('modalMessage');
const txDetails = document.getElementById('txDetails');
const closeModal = document.getElementById('closeModal');

// Initialize
document.addEventListener('DOMContentLoaded', initializeApp);

// Event Listeners
connectBtn.addEventListener('click', connectWallet);
maxBtn.addEventListener('click', setMaxAmount);
approveBtn.addEventListener('click', approveTokens);
stakeBtn.addEventListener('click', stakeTokens);
unstakeBtn.addEventListener('click', unstakeTokens);
claimBtn.addEventListener('click', claimRewards);
closeModal.addEventListener('click', () => {
    transactionModal.style.display = 'none';
});

// Modal close on outside click
window.addEventListener('click', (e) => {
    if (e.target === transactionModal) {
        transactionModal.style.display = 'none';
    }
});

// Initialize Application
async function initializeApp() {
    console.log('Initializing ENiAC Staking DApp...');
    
    // Check for MetaMask
    if (typeof window.ethereum !== 'undefined') {
        console.log('MetaMask detected');
        
        provider = new ethers.providers.Web3Provider(window.ethereum);
        
        // Check if already connected
        try {
            const accounts = await provider.listAccounts();
            if (accounts.length > 0) {
                console.log('Found cached account');
                await setupConnection();
            }
        } catch (error) {
            console.log('No cached account');
        }
        
        // Listen for account changes
        window.ethereum.on('accountsChanged', handleAccountsChanged);
        
        // Listen for chain changes
        window.ethereum.on('chainChanged', handleChainChanged);
        
    } else {
        console.log('MetaMask not found');
        updateUIForNoWallet();
    }
}

// Handle Account Changes
async function handleAccountsChanged(accounts) {
    console.log('Accounts changed:', accounts);
    
    if (accounts.length === 0) {
        // User disconnected
        disconnectWallet();
        showNotification('Wallet disconnected', 'warning');
    } else {
        // Account changed
        userAddress = accounts[0];
        await updateWalletInfo();
        showNotification('Account changed successfully', 'success');
    }
}

// Handle Chain Changes
function handleChainChanged(chainId) {
    console.log('Chain changed to:', chainId);
    // Reload page to reset state
    window.location.reload();
}

// Update UI when no wallet is found
function updateUIForNoWallet() {
    connectBtn.innerHTML = '<i class="fas fa-download"></i> Install MetaMask';
    connectBtn.onclick = () => {
        window.open('https://metamask.io/download/', '_blank');
    };
    
    networkBadge.innerHTML = '<i class="fas fa-exclamation-triangle"></i> No Wallet';
    networkBadge.style.background = 'rgba(239, 68, 68, 0.2)';
    networkBadge.style.color = '#f87171';
}

// Connect Wallet
async function connectWallet() {
    try {
        if (!window.ethereum) {
            showNotification('Please install MetaMask first!', 'error');
            return;
        }
        
        showModal('Connecting...', 'Please approve the connection in MetaMask');
        
        // Request account access
        await window.ethereum.request({ method: 'eth_requestAccounts' });
        
        await setupConnection();
        
        transactionModal.style.display = 'none';
        showNotification('Wallet connected successfully!', 'success');
        
    } catch (error) {
        console.error('Connection error:', error);
        transactionModal.style.display = 'none';
        
        if (error.code === 4001) {
            showNotification('Connection rejected by user', 'warning');
        } else {
            showNotification('Failed to connect: ' + error.message, 'error');
        }
    }
}

// Setup Connection
async function setupConnection() {
    try {
        provider = new ethers.providers.Web3Provider(window.ethereum);
        signer = provider.getSigner();
        userAddress = await signer.getAddress();
        
        // Update network info
        const network = await provider.getNetwork();
        updateNetworkInfo(network);
        
        // Initialize contracts
        eniacContract = new ethers.Contract(CONTRACT_ADDRESSES.ENIAC_TOKEN, ENIAC_ABI, signer);
        masterchefContract = new ethers.Contract(CONTRACT_ADDRESSES.MASTERCHEF, MASTERCHEF_ABI, signer);
        
        // Update UI
        updateWalletUI();
        enableButtons();
        
        // Load user data
        await loadUserData();
        
        console.log('Connection setup completed');
        
    } catch (error) {
        console.error('Setup error:', error);
        showNotification('Setup error: ' + error.message, 'error');
    }
}

// Update Network Info
function updateNetworkInfo(network) {
    const networkMap = {
        1: { name: 'Ethereum Mainnet', color: '#10b981' },
        5: { name: 'Goerli Testnet', color: '#f59e0b' },
        137: { name: 'Polygon', color: '#8b5cf6' },
        56: { name: 'BSC', color: '#f59e0b' }
    };
    
    const networkInfo = networkMap[network.chainId] || { 
        name: `Chain ${network.chainId}`, 
        color: '#94a3b8' 
    };
    
    networkBadge.innerHTML = `
        <i class="fas fa-circle" style="color: ${networkInfo.color}"></i>
        <span>${networkInfo.name}</span>
    `;
    networkBadge.style.background = `rgba(${parseInt(networkInfo.color.slice(1, 3), 16)}, ${parseInt(networkInfo.color.slice(3, 5), 16)}, ${parseInt(networkInfo.color.slice(5, 7), 16)}, 0.2)`;
    networkBadge.style.color = networkInfo.color;
}

// Update Wallet UI
function updateWalletUI() {
    if (userAddress) {
        const shortAddress = `${userAddress.substring(0, 6)}...${userAddress.substring(userAddress.length - 4)}`;
        connectBtn.innerHTML = '<i class="fas fa-check"></i> Connected';
        connectBtn.classList.add('connected');
        
        // Update wallet info in UI if exists
        const walletElement = document.getElementById('wallet');
        if (walletElement) {
            walletElement.textContent = shortAddress;
        }
    }
}

// Enable Buttons
function enableButtons() {
    approveBtn.disabled = false;
    stakeBtn.disabled = false;
    unstakeBtn.disabled = false;
    claimBtn.disabled = false;
}

// Disconnect Wallet
function disconnectWallet() {
    userAddress = null;
    signer = null;
    
    connectBtn.innerHTML = '<i class="fas fa-wallet"></i> Connect Wallet';
    connectBtn.classList.remove('connected');
    
    networkBadge.innerHTML = '<i class="fas fa-circle"></i> Not Connected';
    networkBadge.style.background = 'rgba(239, 68, 68, 0.2)';
    networkBadge.style.color = '#f87171';
    
    approveBtn.disabled = true;
    stakeBtn.disabled = true;
    unstakeBtn.disabled = true;
    claimBtn.disabled = true;
    
    // Reset UI
    walletBalance.textContent = '0 ENiAC';
    stakedAmount.textContent = '0 ENiAC';
    pendingRewards.textContent = '0 ENiAC';
    availableBalance.textContent = '0';
    stakeAmount.value = '';
}

// Load User Data
async function loadUserData() {
    try {
        if (!userAddress || !eniacContract || !masterchefContract) {
            return;
        }
        
        console.log('Loading user data...');
        
        // Get decimals
        const decimals = await eniacContract.decimals();
        
        // Load ENiAC balance
        const balance = await eniacContract.balanceOf(userAddress);
        const formattedBalance = ethers.utils.formatUnits(balance, decimals);
        walletBalance.textContent = `${parseFloat(formattedBalance).toFixed(2)} ENiAC`;
        availableBalance.textContent = parseFloat(formattedBalance).toFixed(2);
        
        // Try to load staking data from pool 1 (ENiAC single stake)
        try {
            const userInfo = await masterchefContract.userInfo(1, userAddress);
            const staked = ethers.utils.formatUnits(userInfo.amount, decimals);
            stakedAmount.textContent = `${parseFloat(staked).toFixed(2)} ENiAC`;
            
            // Update pool 1 display
            document.getElementById('pool1Stake').textContent = `${parseFloat(staked).toFixed(2)} ENiAC`;
            
            // Load pending rewards
            const pending = await masterchefContract.pendingANT(1, userAddress);
            const pendingFormatted = ethers.utils.formatUnits(pending, decimals);
            pendingRewards.textContent = `${parseFloat(pendingFormatted).toFixed(2)} ENiAC`;
            document.getElementById('pool1Rewards').textContent = `${parseFloat(pendingFormatted).toFixed(2)} ENiAC`;
            
        } catch (poolError) {
            console.log('Pool 1 not found, trying pool 0...');
            try {
                const userInfo = await masterchefContract.userInfo(0, userAddress);
                const staked = ethers.utils.formatUnits(userInfo.amount, decimals);
                stakedAmount.textContent = `${parseFloat(staked).toFixed(2)} ENiAC`;
                
                const pending = await masterchefContract.pendingANT(0, userAddress);
                const pendingFormatted = ethers.utils.formatUnits(pending, decimals);
                pendingRewards.textContent = `${parseFloat(pendingFormatted).toFixed(2)} ENiAC`;
                
            } catch (error) {
                console.log('Could not load pool data:', error);
            }
        }
        
        // Check allowance
        const allowance = await eniacContract.allowance(userAddress, CONTRACT_ADDRESSES.MASTERCHEF);
        const allowanceFormatted = ethers.utils.formatUnits(allowance, decimals);
        
        if (parseFloat(allowanceFormatted) > 0) {
            approveBtn.innerHTML = '<i class="fas fa-check"></i> Approved';
            approveBtn.disabled = true;
            approveBtn.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
        }
        
        console.log('User data loaded successfully');
        
    } catch (error) {
        console.error('Error loading user data:', error);
        showNotification('Error loading data: ' + error.message, 'error');
    }
}

// Set Max Amount
function setMaxAmount() {
    const balance = parseFloat(availableBalance.textContent);
    if (!isNaN(balance) && balance > 0) {
        stakeAmount.value = balance;
    }
}

// Approve Tokens
async function approveTokens() {
    try {
        if (!userAddress) {
            showNotification('Please connect your wallet first!', 'warning');
            return;
        }
        
        const amount = stakeAmount.value;
        if (!amount || parseFloat(amount) <= 0) {
            showNotification('Please enter a valid amount!', 'warning');
            return;
        }
        
        showModal('Approving Tokens', 'Please approve the transaction in your wallet');
        
        const decimals = await eniacContract.decimals();
        const amountWei = ethers.utils.parseUnits(amount, decimals);
        
        const tx = await eniacContract.approve(CONTRACT_ADDRESSES.MASTERCHEF, amountWei);
        
        modalMessage.textContent = 'Transaction submitted. Waiting for confirmation...';
        txDetails.innerHTML = `
            <p>Transaction Hash:</p>
            <a href="https://etherscan.io/tx/${tx.hash}" target="_blank" style="color: #60a5fa;">
                ${tx.hash.substring(0, 20)}...
            </a>
        `;
        
        const receipt = await tx.wait();
        
        if (receipt.status === 1) {
            modalMessage.textContent = 'Approval successful!';
            
            setTimeout(() => {
                transactionModal.style.display = 'none';
                showNotification('Tokens approved successfully!', 'success');
                
                // Update approve button
                approveBtn.innerHTML = '<i class="fas fa-check"></i> Approved';
                approveBtn.disabled = true;
                approveBtn.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
                
            }, 2000);
        }
        
    } catch (error) {
        console.error('Approval error:', error);
        modalMessage.textContent = 'Error: ' + error.message;
        
        setTimeout(() => {
            transactionModal.style.display = 'none';
            showNotification('Approval failed: ' + error.message, 'error');
        }, 3000);
    }
}

// Stake Tokens
async function stakeTokens() {
    try {
        if (!userAddress) {
            showNotification('Please connect your wallet first!', 'warning');
            return;
        }
        
        const amount = stakeAmount.value;
        if (!amount || parseFloat(amount) <= 0) {
            showNotification('Please enter a valid amount!', 'warning');
            return;
        }
        
        showModal('Staking Tokens', 'Please confirm the stake transaction');
        
        const decimals = await eniacContract.decimals();
        const amountWei = ethers.utils.parseUnits(amount, decimals);
        
        // Check allowance
        const allowance = await eniacContract.allowance(userAddress, CONTRACT_ADDRESSES.MASTERCHEF);
        if (allowance.lt(amountWei)) {
            showNotification('Please approve tokens first!', 'warning');
            transactionModal.style.display = 'none';
            return;
        }
        
        // Try pool 1, fallback to pool 0
        let poolId = 1;
        try {
            await masterchefContract.poolInfo(poolId);
        } catch {
            poolId = 0;
        }
        
        const tx = await masterchefContract.deposit(poolId, amountWei);
        
        modalMessage.textContent = 'Transaction submitted. Waiting for confirmation...';
        txDetails.innerHTML = `
            <p>Transaction Hash:</p>
            <a href="https://etherscan.io/tx/${tx.hash}" target="_blank" style="color: #60a5fa;">
                ${tx.hash.substring(0, 20)}...
            </a>
        `;
        
        const receipt = await tx.wait();
        
        if (receipt.status === 1) {
            modalMessage.textContent = 'Stake successful!';
            
            setTimeout(() => {
                transactionModal.style.display = 'none';
                showNotification(`Successfully staked ${amount} ENiAC!`, 'success');
                
                // Reset form and reload data
                stakeAmount.value = '';
                loadUserData();
                
            }, 2000);
        }
        
    } catch (error) {
        console.error('Stake error:', error);
        modalMessage.textContent = 'Error: ' + error.message;
        
        setTimeout(() => {
            transactionModal.style.display = 'none';
            showNotification('Stake failed: ' + error.message, 'error');
        }, 3000);
    }
}

// Unstake Tokens
async function unstakeTokens() {
    try {
        if (!userAddress) {
            showNotification('Please connect your wallet first!', 'warning');
            return;
        }
        
        const amount = stakeAmount.value;
        if (!amount || parseFloat(amount) <= 0) {
            showNotification('Please enter a valid amount!', 'warning');
            return;
        }
        
        showModal('Unstaking Tokens', 'Please confirm the unstake transaction');
        
        const decimals = await eniacContract.decimals();
        const amountWei = ethers.utils.parseUnits(amount, decimals);
        
        let poolId = 1;
        try {
            await masterchefContract.poolInfo(poolId);
        } catch {
            poolId = 0;
        }
        
        const tx = await masterchefContract.withdraw(poolId, amountWei);
        
        modalMessage.textContent = 'Transaction submitted. Waiting for confirmation...';
        txDetails.innerHTML = `
            <p>Transaction Hash:</p>
            <a href="https://etherscan.io/tx/${tx.hash}" target="_blank" style="color: #60a5fa;">
                ${tx.hash.substring(0, 20)}...
            </a>
        `;
        
        const receipt = await tx.wait();
        
        if (receipt.status === 1) {
            modalMessage.textContent = 'Unstake successful!';
            
            setTimeout(() => {
                transactionModal.style.display = 'none';
                showNotification(`Successfully unstaked ${amount} ENiAC!`, 'success');
                
                // Reset form and reload data
                stakeAmount.value = '';
                loadUserData();
                
            }, 2000);
        }
        
    } catch (error) {
        console.error('Unstake error:', error);
        modalMessage.textContent = 'Error: ' + error.message;
        
        setTimeout(() => {
            transactionModal.style.display = 'none';
            showNotification('Unstake failed: ' + error.message, 'error');
        }, 3000);
    }
}

// Claim Rewards
async function claimRewards() {
    try {
        if (!userAddress) {
            showNotification('Please connect your wallet first!', 'warning');
            return;
        }
        
        showModal('Claiming Rewards', 'Please confirm the claim transaction');
        
        let poolId = 1;
        let pending;
        
        try {
            pending = await masterchefContract.pendingANT(poolId, userAddress);
        } catch {
            poolId = 0;
            pending = await masterchefContract.pendingANT(poolId, userAddress);
        }
        
        if (pending.eq(0)) {
            showNotification('No rewards to claim!', 'warning');
            transactionModal.style.display = 'none';
            return;
        }
        
        // Withdraw 0 amount to claim rewards
        const tx = await masterchefContract.withdraw(poolId, 0);
        
        modalMessage.textContent = 'Transaction submitted. Waiting for confirmation...';
        txDetails.innerHTML = `
            <p>Transaction Hash:</p>
            <a href="https://etherscan.io/tx/${tx.hash}" target="_blank" style="color: #60a5fa;">
                ${tx.hash.substring(0, 20)}...
            </a>
        `;
        
        const receipt = await tx.wait();
        
        if (receipt.status === 1) {
            modalMessage.textContent = 'Rewards claimed successfully!';
            
            setTimeout(() => {
                transactionModal.style.display = 'none';
                showNotification('Rewards claimed successfully!', 'success');
                loadUserData();
                
            }, 2000);
        }
        
    } catch (error) {
        console.error('Claim error:', error);
        modalMessage.textContent = 'Error: ' + error.message;
        
        setTimeout(() => {
            transactionModal.style.display = 'none';
            showNotification('Claim failed: ' + error.message, 'error');
        }, 3000);
    }
}

// Pool Functions (Demo)
function stakeInPool(poolId) {
    showNotification(`Staking in Pool ${poolId} - Feature coming soon!`, 'info');
}

function withdrawFromPool(poolId) {
    showNotification(`Withdrawing from Pool ${poolId} - Feature coming soon!`, 'info');
}

// Update Wallet Info
async function updateWalletInfo() {
    if (userAddress) {
        await loadUserData();
    }
}

// Show Modal
function showModal(title, message) {
    document.getElementById('modalTitle').textContent = title;
    modalMessage.textContent = message;
    txDetails.innerHTML = '';
    transactionModal.style.display = 'flex';
}

// Show Notification
function showNotification(message, type = 'success') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <span>${message}</span>
        </div>
    `;
    
    // Add styles
    notification.style.position = 'fixed';
    notification.style.top = '20px';
    notification.style.right = '20px';
    notification.style.padding = '15px 20px';
    notification.style.borderRadius = '10px';
    notification.style.color = 'white';
    notification.style.zIndex = '1000';
    notification.style.minWidth = '300px';
    notification.style.boxShadow = '0 5px 15px rgba(0,0,0,0.3)';
    notification.style.animation = 'slideIn 0.3s ease';
    
    // Set background based on type
    if (type === 'success') {
        notification.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
    } else if (type === 'error') {
        notification.style.background = 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)';
    } else if (type === 'warning') {
        notification.style.background = 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)';
    } else {
        notification.style.background = 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)';
    }
    
    // Add to document
    document.body.appendChild(notification);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 5000);
    
    // Add animation keyframes
    if (!document.getElementById('notificationStyles')) {
        const style = document.createElement('style');
        style.id = 'notificationStyles';
        style.textContent = `
            @keyframes slideIn {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes slideOut {
                from { transform: translateX(0); opacity: 1; }
                to { transform: translateX(100%); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    }
}

// Make functions global for HTML onclick handlers
window.stakeInPool = stakeInPool;
window.withdrawFromPool = withdrawFromPool;

console.log('ENiAC Staking DApp initialized successfully');