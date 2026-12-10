<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Transaction;
use App\Models\Wallet;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class FinanceController extends Controller
{
    private const PERIOD = [
        'wallet_id' => 'sometimes|integer|min:1',
        'month' => 'sometimes|integer|between:1,12',
        'year' => 'sometimes|integer|between:1,9999',
    ];

    public function currencies(): JsonResponse
    {
        return $this->success('Get all currencies successful', [
            'currencies' => DB::table('currencies')->orderBy('id')->get(),
        ]);
    }

    public function categories(): JsonResponse
    {
        return $this->success('Get all categories successful', ['categories' => Category::orderBy('id')->get()]);
    }

    public function wallets(Request $request): JsonResponse
    {
        $wallets = Wallet::withBalance()->where('user_id', $request->user()->id)->orderBy('id')->get();

        return $this->success('Get all wallets successful', compact('wallets'));
    }

    public function wallet(Request $request, string $walletId): JsonResponse
    {
        $wallet = $this->ownedWallet(Wallet::withBalance(), $walletId, $request);

        return $this->success('Get detail wallet successful', $wallet);
    }

    public function addWallet(Request $request): JsonResponse
    {
        $values = $request->validate(['name' => 'required|string|max:255', 'currency_code' => 'required|exists:currencies,code']);
        $wallet = Wallet::create($values + ['user_id' => $request->user()->id]);

        return $this->success('Wallet added successful', $wallet, 201);
    }

    public function updateWallet(Request $request, string $walletId): JsonResponse
    {
        $wallet = $this->ownedWallet(Wallet::query(), $walletId, $request);
        $wallet->update($request->validate(['name' => 'required|string|max:255']));

        return $this->success('Wallet updated successful', $wallet);
    }

    public function deleteWallet(Request $request, string $walletId): JsonResponse
    {
        DB::transaction(function () use ($request, $walletId) {
            $this->ownedWallet(Wallet::lockForUpdate(), $walletId, $request)->delete();
        }, 3);

        return $this->success('Wallet deleted successful');
    }

    public function transactions(Request $request): JsonResponse
    {
        $values = $request->validate(self::PERIOD + ['page' => 'sometimes|integer|between:1,1000000', 'per_page' => 'sometimes|integer|between:1,100']);
        $entries = $this->filteredTransactions($request, $values)
            ->with(['wallet', 'category'])
            ->orderByDesc('date')->orderByDesc('id')
            ->paginate($values['per_page'] ?? 25)
            ->withQueryString();

        return response()->json($entries);
    }

    public function addTransaction(Request $request): JsonResponse
    {
        $walletExists = Rule::exists('wallets', 'id')->whereNull('deleted_at');
        $values = $request->validate([
            'wallet_id' => ['required', 'integer', $walletExists],
            'category_id' => ['required_without:target_wallet_id', Rule::prohibitedIf($request->has('target_wallet_id')), 'integer', 'exists:categories,id'],
            'target_wallet_id' => ['sometimes', 'required', 'integer', 'different:wallet_id', $walletExists],
            'amount' => 'required|integer|min:1|max:9007199254740991',
            'date' => 'required|date_format:Y-m-d',
            'note' => 'nullable|string|max:500',
        ]);

        $entry = DB::transaction(function () use ($request, $values) {
            if (isset($values['target_wallet_id'])) {
                return $this->transfer($request, $values);
            }
            $this->ownedWallet(Wallet::lockForUpdate(), $values['wallet_id'], $request);

            return Transaction::create($values);
        }, 3);

        return $this->success('Transaction added successful', $entry, 201);
    }

    public function deleteTransaction(Request $request, string $transactionId): JsonResponse
    {
        DB::transaction(function () use ($request, $transactionId) {
            $entry = Transaction::with('wallet')->findOrFail($transactionId);
            abort_if($entry->wallet === null, 404);
            abort_unless($entry->wallet->user_id === $request->user()->id, 403);
            if ($entry->transfer_id) {
                Transaction::where('transfer_id', $entry->transfer_id)->delete();
            } else {
                $entry->delete();
            }
        }, 3);

        return $this->success('Transaction deleted successful');
    }

    public function summary(Request $request, string $type): JsonResponse
    {
        $values = $request->validate(self::PERIOD + ['currency_code' => 'sometimes|exists:currencies,code']);
        $query = $this->filteredTransactions($request, $values)
            ->whereHas('category', fn (Builder $category) => $category->where('type', strtoupper($type)));
        if (isset($values['currency_code'])) {
            $query->whereHas('wallet', fn (Builder $wallet) => $wallet->where('currency_code', $values['currency_code']));
        }
        $summary = $query->selectRaw('category_id, SUM(amount) AS amount')
            ->with('category')->groupBy('category_id')->orderByDesc('amount')->orderBy('category_id')
            ->get()->map(fn (Transaction $row) => ['category' => $row->category, 'amount' => $row->amount]);

        return $this->success("Get summary by $type category successful", compact('summary'));
    }

    private function ownedWallet(Builder $query, int|string $id, Request $request): Wallet
    {
        $wallet = $query->findOrFail($id);
        abort_unless($wallet->user_id === $request->user()->id, 403);

        return $wallet;
    }

    private function filteredTransactions(Request $request, array $values): Builder
    {
        $query = Transaction::whereHas('wallet', fn (Builder $wallet) => $wallet->where('user_id', $request->user()->id));
        if (isset($values['wallet_id'])) {
            $this->ownedWallet(Wallet::query(), $values['wallet_id'], $request);
            $query->where('wallet_id', $values['wallet_id']);
        }
        if (isset($values['month'])) {
            $query->whereMonth('date', $values['month']);
        }
        if (isset($values['year'])) {
            $query->whereYear('date', $values['year']);
        }

        return $query;
    }

    private function transfer(Request $request, array $values): Transaction
    {
        $wallets = Wallet::whereIn('id', [$values['wallet_id'], $values['target_wallet_id']])
            ->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        $source = $wallets->get($values['wallet_id']);
        $target = $wallets->get($values['target_wallet_id']);
        abort_unless($source && $target, 404);
        abort_unless($source->user_id === $request->user()->id && $target->user_id === $request->user()->id, 403);

        if ($source->currency_code !== $target->currency_code) {
            throw ValidationException::withMessages(['target_wallet_id' => 'Both wallets must use the same currency.']);
        }

        $categories = Category::whereIn('name', ['Outgoing Transfer', 'Incoming Transfer'])->pluck('id', 'name');
        $common = ['transfer_id' => (string) Str::uuid()] + $values;
        $outgoing = Transaction::create([
            'wallet_id' => $source->id,
            'category_id' => $categories['Outgoing Transfer'],
        ] + $common);
        Transaction::create([
            'wallet_id' => $target->id,
            'category_id' => $categories['Incoming Transfer'],
        ] + $common);

        return $outgoing;
    }
}
