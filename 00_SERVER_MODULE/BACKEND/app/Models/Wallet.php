<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

class Wallet extends Model
{
    use SoftDeletes;

    protected $fillable = ['user_id', 'name', 'currency_code'];

    protected function casts(): array
    {
        return ['balance' => 'integer', 'user_id' => 'integer'];
    }

    #[Scope]
    protected function withBalance(Builder $query): Builder
    {
        return $query->addSelect([
            'balance' => DB::table('transactions')
                ->join('categories', 'categories.id', '=', 'transactions.category_id')
                ->whereColumn('transactions.wallet_id', 'wallets.id')
                ->selectRaw('COALESCE(SUM(CASE WHEN categories.type = ? THEN transactions.amount ELSE -transactions.amount END), 0)', ['INCOME']),
        ]);
    }
}
