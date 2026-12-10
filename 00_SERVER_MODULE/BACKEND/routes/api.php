<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\FinanceController;
use Illuminate\Support\Facades\Route;

Route::post('auth/register', [AuthController::class, 'register'])->middleware('throttle:12,1');
Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:12,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('auth/logout', [AuthController::class, 'logout']);
    Route::get('currencies', [FinanceController::class, 'currencies']);
    Route::get('categories', [FinanceController::class, 'categories']);
    Route::get('wallets', [FinanceController::class, 'wallets']);
    Route::post('wallets', [FinanceController::class, 'addWallet']);
    Route::get('wallets/{walletId}', [FinanceController::class, 'wallet'])->whereNumber('walletId');
    Route::put('wallets/{walletId}', [FinanceController::class, 'updateWallet'])->whereNumber('walletId');
    Route::delete('wallets/{walletId}', [FinanceController::class, 'deleteWallet'])->whereNumber('walletId');
    Route::get('transactions', [FinanceController::class, 'transactions']);
    Route::post('transactions', [FinanceController::class, 'addTransaction']);
    Route::delete('transactions/{transactionId}', [FinanceController::class, 'deleteTransaction'])->whereNumber('transactionId');
    Route::get('reports/summary-by-category/{type}', [FinanceController::class, 'summary'])->whereIn('type', ['income', 'expense']);
});
