<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $request->merge(['email' => is_string($request->email) ? strtolower($request->email) : $request->email]);
        $values = $request->validate([
            'full_name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users'],
            'password' => ['required', 'string', 'min:6', 'max:72'],
        ]);
        if (strlen($values['password']) > 72) {
            throw ValidationException::withMessages(['password' => 'The password may not exceed 72 bytes.']);
        }

        try {
            $user = User::create(['name' => $values['full_name'], 'email' => $values['email'], 'password' => $values['password']]);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['email' => 'The email has already been taken.']);
        }

        return $this->success('Registration successful', $this->session($user), 201);
    }

    public function login(Request $request): JsonResponse
    {
        $values = $request->validate(['email' => ['required', 'email'], 'password' => ['required', 'string']]);
        $user = User::where('email', strtolower($values['email']))->first();
        abort_unless($user && strlen($values['password']) <= 72 && Hash::check($values['password'], $user->password), 401);

        return $this->success('Login successful', $this->session($user));
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return $this->success('Logout successful');
    }

    private function session(User $user): array
    {
        return $user->toArray() + ['token' => $user->createToken('PintarMenabung')->plainTextToken];
    }
}
