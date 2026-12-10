<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $time = now();
        $currencies = [
            ['USD', 'US Dollar', '$'],
            ['IDR', 'Indonesian Rupiah', 'Rp'],
            ['EUR', 'Euro', '€'],
            ['SGD', 'Singapore Dollar', 'S$'],
        ];
        $categories = [
            ['Outgoing Transfer', '⬆️', '#E17055', 'EXPENSE'],
            ['Incoming Transfer', '⬇️', '#00B894', 'INCOME'],
            ['Food & Drinks', '🍔', '#FD9644', 'EXPENSE'],
            ['Transport', '🚆', '#667EEA', 'EXPENSE'],
            ['Groceries', '🛒', '#55EFC4', 'EXPENSE'],
            ['Bills', '🧾', '#A55EEA', 'EXPENSE'],
            ['Shopping', '🛍️', '#EC708E', 'EXPENSE'],
            ['Salary', '💼', '#287D61', 'INCOME'],
            ['Bonus', '🎁', '#4AA779', 'INCOME'],
            ['Other Income', '💰', '#7AB45F', 'INCOME'],
            ['Other Expense', '💸', '#D85757', 'EXPENSE'],
        ];
        foreach ($currencies as [$code, $name, $symbol]) {
            DB::table('currencies')->updateOrInsert(['code' => $code], compact('name', 'symbol') + ['created_at' => $time, 'updated_at' => $time]);
        }
        foreach ($categories as [$name, $icon, $color, $type]) {
            DB::table('categories')->updateOrInsert(['name' => $name], compact('icon', 'color', 'type') + ['created_at' => $time, 'updated_at' => $time]);
        }
    }
}
